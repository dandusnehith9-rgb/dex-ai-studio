import { createHash } from "node:crypto";
import { createWriteStream } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { z } from "zod";
import type { UpdateState } from "../src/update-state";
import { repository } from "../updater/channel.json";

export type Edition = "Setup" | "Portable";
const versionPattern = /^(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})$/;
type Package = { version: string; url: string; digest: string; size: number };

export function newer(candidate: string, installed: string) {
  if (!versionPattern.test(candidate) || !versionPattern.test(installed))
    return false;
  const local = installed.split(".").map(Number);
  for (const [index, part] of candidate.split(".").entries()) {
    if (Number(part) !== local[index]) return Number(part) > local[index];
  }
  return false;
}

export function selectPackage(
  input: unknown,
  installed: string,
  edition: Edition,
): Package | null {
  const release = z
    .object({
      draft: z.boolean(),
      prerelease: z.boolean(),
      tag_name: z.string(),
      assets: z.array(
        z.object({
          name: z.string(),
          browser_download_url: z.string(),
          digest: z.string().nullable(),
          size: z.number().int(),
        }),
      ),
    })
    .parse(input);
  const version = release.tag_name.slice(1);
  if (
    release.draft ||
    release.prerelease ||
    !release.tag_name.startsWith("v") ||
    !newer(version, installed)
  )
    return null;
  const name = `DEX-AI-Studio-${edition}.exe`;
  const asset = release.assets.find((a) => a.name === name);
  const url = `https://github.com/${repository}/releases/download/v${version}/${name}`;
  if (
    !asset ||
    asset.browser_download_url !== url ||
    !asset.digest ||
    !/^sha256:[a-f0-9]{64}$/.test(asset.digest) ||
    asset.size <= 0 ||
    asset.size > 1024 ** 3
  ) {
    throw Error("The release does not have a verifiable Windows package yet.");
  }
  return { version, url, digest: asset.digest.slice(7), size: asset.size };
}

export async function downloadPackage(
  pkg: Package,
  destination: string,
  signal: AbortSignal,
  progress: (n: number) => void,
) {
  let url = pkg.url;
  for (let hop = 0; hop < 5; hop++) {
    const response = await fetch(url, { redirect: "manual", signal });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (!location) throw Error("Missing release download location.");
      const next = new URL(location, url);
      if (
        next.protocol !== "https:" ||
        next.port ||
        next.username ||
        next.password ||
        ![
          "github.com",
          "release-assets.githubusercontent.com",
          "objects.githubusercontent.com",
        ].includes(next.hostname)
      )
        throw Error("Unexpected release download host.");
      url = next.href;
      continue;
    }
    if (!response.ok || !response.body)
      throw Error(`Download failed (HTTP ${response.status}).`);
    const hash = createHash("sha256");
    let received = 0;
    const meter = new Transform({
      transform(chunk: Buffer, _encoding, cb) {
        received += chunk.length;
        if (received > pkg.size)
          return cb(Error("Download exceeded the published size."));
        hash.update(chunk);
        progress(received);
        cb(null, chunk);
      },
    });
    await pipeline(
      Readable.from(response.body as unknown as AsyncIterable<Uint8Array>),
      meter,
      createWriteStream(destination, { flags: "wx" }),
      { signal },
    );
    if (received !== pkg.size || hash.digest("hex") !== pkg.digest)
      throw Error(
        "Verification failed. The downloaded package will not be installed.",
      );
    return;
  }
  throw Error("Too many release download redirects.");
}

type Options = {
  installed: string;
  edition: Edition | null;
  temp: string;
  changed: (state: UpdateState) => void;
  canRestart: () => void;
  readRelease: () => Promise<unknown>;
  install: (dir: string, file: string, digest: string) => Promise<void>;
};
export class Updates {
  state: UpdateState;
  private pkg: Package | null = null;
  private active = false;
  private stop = new AbortController();
  private transfer?: AbortController;
  constructor(private options: Options) {
    this.state = {
      phase: options.edition ? "checking" : "disabled",
      installed: options.installed,
    };
  }
  private set(phase: UpdateState["phase"], extra: Partial<UpdateState> = {}) {
    this.state = {
      installed: this.options.installed,
      phase,
      ...(this.pkg && { version: this.pkg.version }),
      ...extra,
    };
    this.options.changed(this.state);
  }
  async check() {
    if (
      !this.options.edition ||
      this.active ||
      this.state.phase === "installing"
    )
      return this.state;
    this.active = true;
    if (!this.pkg) this.set("checking");
    try {
      this.pkg = selectPackage(
        await this.options.readRelease(),
        this.options.installed,
        this.options.edition,
      );
      this.set(this.pkg ? "available" : "current");
    } catch {
      this.set(this.pkg ? "available" : "offline", {
        message:
          "Couldn't check GitHub. You can keep working and try again later.",
      });
    } finally {
      this.active = false;
    }
    return this.state;
  }
  async apply() {
    if (!this.pkg || this.state.phase !== "available" || this.active) return;
    const pkg = this.pkg;
    this.active = true;
    let dir: string | undefined;
    try {
      this.options.canRestart();
      this.set("downloading", { received: 0, total: pkg.size });
      this.transfer = new AbortController();
      await fs.mkdir(this.options.temp, { recursive: true });
      dir = await fs.mkdtemp(path.join(this.options.temp, "dex-update-"));
      const file = path.join(dir, "package.exe");
      let last = 0;
      await downloadPackage(
        pkg,
        file,
        AbortSignal.any([
          this.stop.signal,
          this.transfer.signal,
          AbortSignal.timeout(15 * 60_000),
        ]),
        (n) => {
          if (Date.now() - last > 100 || n === pkg.size) {
            this.set(n === pkg.size ? "verifying" : "downloading", {
              received: n,
              total: pkg.size,
            });
            last = Date.now();
          }
        },
      );
      this.options.canRestart();
      this.set("installing");
      await this.options.install(dir, file, pkg.digest);
      dir = undefined; // The handoff helper owns the verified file now.
    } catch (error) {
      this.set("available", {
        message:
          error instanceof Error
            ? error.message
            : "The update could not be installed.",
      });
    } finally {
      this.transfer = undefined;
      if (dir)
        await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
      this.active = false;
    }
  }
  close() {
    this.stop.abort();
  }
  cancel() {
    this.transfer?.abort(Error("Download cancelled."));
  }
}

import { afterEach, expect, it, vi } from "vitest";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { createHash } from "node:crypto";
import {
  downloadPackage,
  newer,
  selectPackage,
  Updates,
} from "../desktop/updates";
const body = Buffer.from("test release artifact");
const digest = createHash("sha256").update(body).digest("hex");
function release() {
  return {
    draft: false,
    prerelease: false,
    tag_name: "v1.10.2",
    assets: (["Setup", "Portable"] as const).map((edition) => {
      const name = `DEX-AI-Studio-${edition}.exe`;
      return {
        name,
        browser_download_url: `https://github.com/dandusnehith9-rgb/dex-ai-studio-updates/releases/download/v1.10.2/${name}`,
        digest: `sha256:${digest}`,
        size: body.length,
      };
    }),
  };
}
const dirs: string[] = [];
async function temp() {
  const d = await fs.mkdtemp(path.join(os.tmpdir(), "dex-update-test-"));
  dirs.push(d);
  return d;
}
afterEach(async () => {
  vi.unstubAllGlobals();
  await Promise.all(
    dirs.splice(0).map((d) => fs.rm(d, { recursive: true, force: true })),
  );
});
it("only offers a strictly newer stable tag and the matching Windows edition", () => {
  expect(newer("1.10.2", "1.9.9")).toBe(true);
  expect(newer("1.10.2-rc.1", "1.9.9")).toBe(false);
  for (const version of ["1.10.2", "2.0.0"])
    expect(selectPackage(release(), version, "Portable")).toBeNull();
  for (const flag of ["draft", "prerelease"])
    expect(
      selectPackage({ ...release(), [flag]: true }, "1.0.0", "Setup"),
    ).toBeNull();
  expect(selectPackage(release(), "1.0.0", "Portable")?.url).toMatch(
    /Portable\.exe$/,
  );
});
it("rejects missing digests and unexpected download locations", () => {
  for (const change of [
    { digest: null },
    { browser_download_url: "https://example.com/setup.exe" },
    {
      browser_download_url:
        "https://github.com/dandusnehith9-rgb/dex-ai-studio/releases/download/v1.10.2/DEX-AI-Studio-Setup.exe",
    },
    { size: 0 },
  ]) {
    const data = release();
    Object.assign(data.assets[0], change);
    expect(() => selectPackage(data, "1.0.0", "Setup")).toThrow();
  }
});
it("checks without installing, survives offline startup, and installs only verified bytes once", async () => {
  const dir = await temp();
  const install = vi.fn(async (_d: string, file: string) => {
    expect(await fs.readFile(file)).toEqual(body);
  });
  const readRelease = vi
    .fn()
    .mockRejectedValueOnce(Error("offline"))
    .mockResolvedValue(release());
  const phases: string[] = [];
  const updates = new Updates({
    temp: dir,
    edition: "Setup",
    installed: "1.0.0",
    changed: (s) => phases.push(s.phase),
    readRelease,
    canRestart: () => {},
    install,
  });
  expect((await updates.check()).phase).toBe("offline");
  expect((await updates.check()).phase).toBe("available");
  expect(install).not.toHaveBeenCalled();
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(new Response("wrong"))
      .mockResolvedValueOnce(new Response(body)),
  );
  await updates.apply();
  expect(updates.state.phase).toBe("available");
  expect(install).not.toHaveBeenCalled();
  expect(await fs.readdir(dir)).toEqual([]);
  await Promise.all([updates.apply(), updates.apply()]);
  expect(install).toHaveBeenCalledTimes(1);
  expect(phases).toContain("verifying");
  expect(updates.state.phase).toBe("installing");
});
it("rejects download redirects off GitHub before consuming an artifact", async () => {
  const fetch = vi.fn().mockResolvedValue(
    new Response(null, {
      status: 302,
      headers: { location: "https://example.org/replacement.exe" },
    }),
  );
  vi.stubGlobal("fetch", fetch);
  const pkg = selectPackage(release(), "1.0.0", "Setup")!;
  await expect(
    downloadPackage(
      pkg,
      path.join(await temp(), "pkg.exe"),
      new AbortController().signal,
      () => {},
    ),
  ).rejects.toThrow("host");
  expect(fetch).toHaveBeenCalledTimes(1);
});

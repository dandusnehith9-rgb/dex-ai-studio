import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import fs from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";
const pkg = JSON.parse(await fs.readFile("package.json", "utf8"));
await fs.copyFile(
  "dist/updater/DEX-AI-Studio-Updater.exe",
  "release/DEX-AI-Studio-Updater.exe",
);
const files = [
  "DEX-AI-Studio-Setup.exe",
  "DEX-AI-Studio-Portable.exe",
  "DEX-AI-Studio-Updater.exe",
];
for (const name of ["Reporter", "Vault"]) {
  const file = `DEX-AI-Studio-${name}.exe`;
  await fs.copyFile(
    path.join("dist", "updater", file),
    path.join("release", file),
  );
  files.push(file);
}
// Archive the public executables explicitly; MAIN-Build may also contain user files.
const archive = "DEX-AI-Studio-Windows.zip";
execFileSync("tar.exe", ["-a", "-cf", archive, ...files], {
  cwd: "release",
  stdio: "inherit",
});
files.push(archive);
const sums = [];
for (const f of files) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path.join("release", f)))
    hash.update(chunk);
  sums.push(`${hash.digest("hex")}  ${f}`);
}
await fs.writeFile("release/SHA256SUMS.txt", sums.join("\n") + "\n");
let commit = null;
try {
  commit = execFileSync("git", ["rev-parse", "HEAD"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();
} catch {
  /* Source archives can be built without Git. */
}
await fs.writeFile(
  "release/build-info.json",
  JSON.stringify(
    {
      version: pkg.version,
      commit,
      node: process.version,
      electron: pkg.devDependencies.electron,
      platform: process.platform,
      arch: process.arch,
      builtAt: new Date().toISOString(),
    },
    null,
    2,
  ),
);
console.log(sums.join("\n"));
await fs.mkdir("MAIN-Build", { recursive: true });
for (const file of files) {
  const staging = path.join("MAIN-Build", `${randomUUID()}.tmp`);
  try {
    await fs.copyFile(path.join("release", file), staging);
    await fs.rename(staging, path.join("MAIN-Build", file));
  } finally {
    await fs.rm(staging, { force: true });
  }
}

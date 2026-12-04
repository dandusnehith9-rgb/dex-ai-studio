import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
const { version } = JSON.parse(await fs.readFile("package.json", "utf8"));
const { repository } = JSON.parse(
  await fs.readFile("updater/channel.json", "utf8"),
);
if (!/^[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+$/.test(repository))
  throw Error("Invalid GitHub update repository.");
if (!/^\d+\.\d+\.\d+$/.test(version))
  throw Error("A stable numeric version is required for Windows packaging.");
await fs.mkdir("dist/updater", { recursive: true });
await fs.writeFile(
  "dist/updater/Version.cs",
  `using System.Reflection;
[assembly:AssemblyTitle("DEX AI Studio Updater")]
[assembly:AssemblyProduct("DEX AI Studio")]
[assembly:AssemblyVersion("${version}.0")]
[assembly:AssemblyFileVersion("${version}.0")]
internal static class UpdateChannel { internal const string Repository = "${repository}"; }`,
);
execFileSync(
  path.join(
    process.env.SystemRoot,
    "Microsoft.NET/Framework64/v4.0.30319/csc.exe",
  ),
  [
    "/nologo",
    "/optimize+",
    "/target:winexe",
    "/platform:anycpu",
    "/win32icon:build\\icon.ico",
    "/r:System.Windows.Forms.dll",
    "/out:dist\\updater\\DEX-AI-Studio-Updater.exe",
    "updater\\Program.cs",
    "dist\\updater\\Version.cs",
  ],
  { stdio: "inherit" },
);
for (const name of ["Reporter", "Vault"]) {
  const exe = `dist\\updater\\DEX-AI-Studio-${name}.exe`;
  execFileSync(
    path.join(
      process.env.SystemRoot,
      "Microsoft.NET/Framework64/v4.0.30319/csc.exe",
    ),
    [
      "/nologo",
      "/optimize+",
      "/target:winexe",
      "/platform:anycpu",
      "/win32icon:build\\icon.ico",
      "/r:System.Windows.Forms.dll",
      "/r:System.Drawing.dll",
      "/r:System.Security.dll",
      `/define:${name.toUpperCase()}`,
      `/out:${exe}`,
      "updater\\Companion.cs",
      "dist\\updater\\Version.cs",
    ],
    { stdio: "inherit" },
  );
  execFileSync(path.resolve(exe), ["--self-test"], { timeout: 10000 });
}

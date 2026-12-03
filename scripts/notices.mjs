import fs from "node:fs/promises";
import path from "node:path";
const lock = JSON.parse(await fs.readFile("package-lock.json", "utf8"));
const notices = [];
for (const key of Object.keys(lock.packages).sort()) {
  if (!key) continue;
  let pkg;
  try {
    pkg = JSON.parse(await fs.readFile(path.join(key, "package.json"), "utf8"));
  } catch {
    continue;
  }
  const files = (await fs.readdir(key)).filter((f) =>
    /^(?:licen[cs]e|copying|notice)(?:[.-]|$)/i.test(f),
  );
  const content = [];
  for (const f of files) {
    const p = path.join(key, f);
    if ((await fs.stat(p)).isFile()) content.push(await fs.readFile(p, "utf8"));
  }
  notices.push(
    `${pkg.name} ${pkg.version} — ${JSON.stringify(pkg.license || pkg.licenses || "See upstream terms")}\n${content.join("\n")}`,
  );
}
await fs.mkdir("dist", { recursive: true });
await fs.writeFile(
  "dist/THIRD-PARTY-NOTICES.txt",
  notices.join("\n\n========================================\n\n"),
);

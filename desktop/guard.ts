import path from "node:path";
import { realpath, lstat, mkdir } from "node:fs/promises";
export function endpoint(input: string) {
  const u = new URL(input);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
  if (
    u.username ||
    u.password ||
    u.search ||
    u.hash ||
    !(u.protocol === "https:" || (local && u.protocol === "http:"))
  )
    throw Error(
      "Use HTTPS or a loopback HTTP endpoint without embedded credentials.",
    );
  return u.href.replace(/\/$/, "");
}
function validateRelative(relative: string) {
  if (
    path.isAbsolute(relative) ||
    relative
      .split(/[\\/]/)
      .some(
        (s) =>
          s === ".." ||
          s.includes(":") ||
          (s !== "." && /[. ]$/.test(s)) ||
          /^(?:con|nul|prn|aux|com[1-9]|lpt[1-9])(?:\.|$)/i.test(s) ||
          /^(?:\.git|\.env(?:\..*)?|\.ssh|\.aws|node_modules)$/i.test(s) ||
          /\.(?:pem|key|pfx)$/i.test(s),
      )
  )
    throw Error("Restricted workspace path.");
}
export async function resolveNewFile(root: string, relative: string) {
  validateRelative(relative);
  if (!relative.trim() || /[\\/]$/.test(relative))
    throw Error("Provide a relative file name.");
  let parent = "";
  for (const name of relative.split(/[\\/]/).slice(0, -1)) {
    if (!name || name === ".") continue;
    parent = path.join(parent, name);
    const dir = await resolveFile(root, parent, true);
    try {
      await mkdir(dir);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    }
    if (!(await lstat(await resolveFile(root, parent))).isDirectory())
      throw Error("Parent is not a directory.");
  }
  return resolveFile(root, relative, true);
}
export async function resolveFile(
  root: string,
  relative: string,
  create = false,
) {
  if (!root) throw Error("Choose a workspace folder first.");
  validateRelative(relative);
  const base = await realpath(root),
    target = path.resolve(base, relative);
  let resolved: string;
  try {
    await lstat(target);
    resolved = await realpath(target);
  } catch (error) {
    if (!create || (error as NodeJS.ErrnoException).code !== "ENOENT")
      throw error;
    await lstat(target).then(
      () => {
        throw Error("Unresolved link.");
      },
      () => undefined,
    );
    resolved = path.join(
      await realpath(path.dirname(target)),
      path.basename(target),
    );
  }
  const rel = path.relative(base, resolved);
  if (rel.startsWith("..") || path.isAbsolute(rel) || resolved !== target)
    throw Error("Linked or outside-workspace path.");
  return resolved;
}

import { describe, it, expect, afterEach } from "vitest";
import { createServer } from "node:http";
import {
  mkdtemp,
  writeFile,
  mkdir,
  realpath,
  rm,
  readdir,
  symlink,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { once } from "node:events";
import { openStore } from "../desktop/store";
import { endpoint, resolveFile, resolveNewFile } from "../desktop/guard";
import { discover } from "../desktop/providers";
import type { Provider } from "../src/shared";
const dirs: string[] = [];
async function temp() {
  const dir = await mkdtemp(path.join(tmpdir(), "dex-test-"));
  dirs.push(dir);
  return dir;
}
afterEach(async () => {
  for (const dir of dirs.splice(0))
    await rm(dir, { recursive: true, force: true });
});
describe("workspace and credential boundaries", () => {
  it("validates the entire new path before creating parents and rejects a linked parent", async () => {
    const root = await temp(),
      outside = await temp();
    await expect(
      resolveNewFile(root, "generated/.git/config"),
    ).rejects.toThrow();
    expect(await readdir(root)).toEqual([]);
    await symlink(
      outside,
      path.join(root, "linked"),
      process.platform === "win32" ? "junction" : "dir",
    );
    await expect(
      resolveNewFile(root, "linked/generated/example.txt"),
    ).rejects.toThrow();
    expect(await readdir(outside)).toEqual([]);
  });
  it.each([
    "https://name:secret@example.org",
    "http://example.org",
    "file:///C:/",
    "https://example.com/?token=example",
  ])("rejects unsafe endpoint %s", (url) =>
    expect(() => endpoint(url)).toThrow(),
  );
  it("allows loopback development servers", () =>
    expect(endpoint("http://127.0.0.1:1234/v1/")).toBe(
      "http://127.0.0.1:1234/v1",
    ));
  it("rejects restricted paths and permits new files in existing folders", async () => {
    const root = await temp();
    await mkdir(path.join(root, "src"));
    await writeFile(path.join(root, "src", "a.ts"), "ok");
    for (const p of [
      "../outside",
      ".git/config",
      ".env",
      "src/test.pem",
      "file:stream",
    ])
      await expect(resolveFile(root, p, true)).rejects.toThrow();
    expect(await resolveFile(root, "src/b.ts", true)).toBe(
      path.join(await realpath(root), "src", "b.ts"),
    );
  });
});
it("persists chats, settings and notes across database restarts and cascades deletes", async () => {
  const file = path.join(await temp(), "test.sqlite");
  let s = openStore(file);
  const id = s.create("Ollama", "test", "A conversation");
  s.append(id, "user", "hello");
  s.set("workspace", "example");
  s.db
    .prepare("INSERT INTO notes VALUES(?,?,?,?)")
    .run("one", "Skills", "Example", "Body");
  s.db.close();
  s = openStore(file);
  try {
    expect(s.chats()[0].model).toBe("test");
    expect(s.messages(id)).toEqual([
      { role: "user", content: "hello", image: null },
    ]);
    expect(s.setting("workspace")).toBe("example");
    expect(await s.notes()).toHaveLength(1);
    s.db.prepare("DELETE FROM chats WHERE id=?").run(id);
    expect(s.messages(id)).toEqual([]);
  } finally {
    s.db.close();
  }
});
it.each(["OpenAI", "Gemini", "Anthropic", "Ollama"] as Provider[])(
  "discovers models with protocol-specific headers: %s",
  async (provider) => {
    let auth;
    const server = createServer((req, res) => {
      auth = req.headers;
      res.setHeader("content-type", "application/json");
      res.end(
        JSON.stringify(
          provider === "Gemini"
            ? {
                models: [
                  {
                    name: "models/test",
                    supportedGenerationMethods: ["generateContent"],
                  },
                ],
              }
            : { data: [{ id: "test" }] },
        ),
      );
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    try {
      const addr = server.address() as { port: number };
      expect(
        await discover(
          { provider, model: "", url: `http://127.0.0.1:${addr.port}` },
          "test-key",
        ),
      ).toEqual(["test"]);
      expect(auth).toMatchObject(
        provider === "Gemini"
          ? { "x-goog-api-key": "test-key" }
          : provider === "Anthropic"
            ? { "x-api-key": "test-key" }
            : { authorization: "Bearer test-key" },
      );
    } finally {
      server.close();
    }
  },
);

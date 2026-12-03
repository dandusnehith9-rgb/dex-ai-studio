import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { _electron as electron } from "playwright";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
const [runtime, weights] = process.argv.slice(2);
if (!runtime || !weights)
  throw Error(
    "Usage: node scripts/live-local.mjs <llama-server.exe> <model.gguf>",
  );
const port = Number(process.env.DEX_TEST_PORT || 18752),
  url = `http://127.0.0.1:${port}`;
const dir = await mkdtemp(path.join(os.tmpdir(), "dex-live-"));
const child = spawn(
  runtime,
  [
    "-m",
    weights,
    "--host",
    "127.0.0.1",
    "--port",
    String(port),
    "-c",
    "512",
    "-n",
    "32",
    "--alias",
    "local-smoke",
  ],
  { stdio: "ignore", windowsHide: true },
);
let app;
try {
  let ready = false;
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null)
      throw Error(`llama-server exited ${child.exitCode}`);
    try {
      ready = (
        await fetch(url + "/health", { signal: AbortSignal.timeout(800) })
      ).ok;
    } catch {
      /* Runtime still loading. */
    }
    if (ready) break;
    await delay(250);
  }
  assert.ok(ready, "Local runtime was not ready");
  app = await electron.launch({
    executablePath: path.resolve(
      process.env.DEX_TEST_EXE || "release/win-unpacked/DEX AI Studio.exe",
    ),
    env: { ...process.env, DEX_DATA_DIR: dir },
  });
  const page = await app.firstWindow();
  await page.getByText("Connect your first model", { exact: true }).waitFor();
  const result = await page.evaluate(async (url) => {
    const p = { provider: "llama.cpp", url: url + "/v1", model: "local-smoke" };
    await window.dex.call("profile", p);
    const ids = await window.dex.call("discover", p.provider);
    const chat = await window.dex.call("create", {
      ...p,
      title: "Live inference",
    });
    const usage = await window.dex.call("generate", {
      ...p,
      chat,
      mode: "Chat",
      job: crypto.randomUUID(),
      prompt: "Once upon a time",
    });
    const messages = await window.dex.call("messages", chat);
    return { ids, usage, response: messages.at(-1) };
  }, url);
  assert.ok(result.ids.includes("local-smoke"));
  assert.equal(result.response.role, "assistant");
  assert.ok(result.response.content.trim());
  console.log(
    "PASS live llama.cpp discovery, generation and persistence",
    JSON.stringify({
      model: result.ids[0],
      characters: result.response.content.length,
      tokens: result.usage.tokens,
    }),
  );
} finally {
  if (app) await app.close();
  child.kill();
  await rm(dir, {
    recursive: true,
    force: true,
    maxRetries: 5,
    retryDelay: 200,
  });
}

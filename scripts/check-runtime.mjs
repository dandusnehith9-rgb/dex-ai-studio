import { _electron as electron } from "playwright";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import assert from "node:assert/strict";
const profile = {
  provider: process.env.DEX_LIVE_PROVIDER,
  model: process.env.DEX_LIVE_MODEL,
  url: process.env.DEX_LIVE_URL,
};
if (
  !profile.model ||
  !["Ollama", "LM Studio", "llama.cpp", "vLLM"].includes(profile.provider) ||
  new URL(profile.url).hostname !== "127.0.0.1"
)
  throw Error(
    "Set DEX_LIVE_PROVIDER, DEX_LIVE_MODEL and a loopback DEX_LIVE_URL.",
  );
const dir = await fs.mkdtemp(path.join(os.tmpdir(), "dex-runtime-"));
let app;
try {
  app = await electron.launch({
    executablePath: path.resolve(
      process.env.DEX_TEST_EXE || "release/win-unpacked/DEX AI Studio.exe",
    ),
    env: { ...process.env, DEX_DATA_DIR: dir },
  });
  const page = await app.firstWindow();
  await page.getByText("Connect your first model", { exact: true }).waitFor();
  const report = await page.evaluate(async (p) => {
    await window.dex.call("profile", p);
    const ids = await window.dex.call("discover", p.provider);
    if (!ids.includes(p.model))
      throw Error("Configured model is not installed");
    if (p.provider === "Ollama") {
      const inventory = JSON.parse(
        await window.dex.call("ollama", { op: "list" }),
      );
      if (!inventory.models.some((m) => m.name === p.model))
        throw Error("Native Ollama inventory is missing the model");
      await window.dex.call("inspectModel", p);
    }
    if (p.provider === "LM Studio") {
      const detected = await window.dex.call("detectLocal", p.provider);
      if (detected.url !== p.url)
        throw Error("LM Studio detection returned the wrong endpoint");
      const embed = ids.find((id) => id.includes("embed"));
      if (embed) {
        await window.dex.call("note", {
          id: crypto.randomUUID(),
          title: "Fixture",
          kind: "Knowledge Base",
          body: "A desktop terminal executes commands in a chosen workspace.",
        });
        const matches = await window.dex.call("semanticSearch", {
          query: "How do I run a command?",
          provider: p.provider,
          model: embed,
        });
        if (!matches[0]?.title.startsWith("Fixture"))
          throw Error("Failed to retrieve a cited passage");
      }
    }
    const chat = await window.dex.call("create", {
      ...p,
      title: "Runtime check",
    });
    const usage = await window.dex.call("generate", {
      ...p,
      mode: "Chat",
      chat,
      job: crypto.randomUUID(),
      prompt: "Reply with only the word ready.",
    });
    const messages = await window.dex.call("messages", chat);
    return {
      models: ids.length,
      usage,
      characters:
        messages.at(-1)?.role === "assistant"
          ? messages.at(-1).content.trim().length
          : 0,
    };
  }, profile);
  assert.ok(report.characters > 0);
  console.log(
    `PASS ${profile.provider} discovery, inference and persistence`,
    report,
  );
} finally {
  if (app) await app.close();
  await fs.rm(dir, {
    recursive: true,
    force: true,
    maxRetries: 5,
    retryDelay: 200,
  });
}

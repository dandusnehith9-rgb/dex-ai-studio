import { _electron as electron } from "playwright";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import assert from "node:assert/strict";
// Use an isolated profile and an explicitly selected test server.
const config = process.env.DEX_TEST_BRIDGE;
if (!config)
  throw Error("Set DEX_TEST_BRIDGE to a reviewed stdio configuration.");
const dir = await fs.mkdtemp(path.join(os.tmpdir(), "dex-engine-"));
let app;
try {
  app = await electron.launch({
    executablePath: path.resolve("release/win-unpacked/DEX AI Studio.exe"),
    env: { ...process.env, DEX_DATA_DIR: dir },
  });
  const page = await app.firstWindow();
  await page.getByText("Connect your first model", { exact: true }).waitFor();
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = async (_win, options) => ({
      response: [
        "Run this MCP server as your Windows user?",
        "Execute MCP tool: get_scene_info?",
      ].includes(options.message)
        ? 1
        : 0,
      checkboxChecked: false,
    });
  });
  const report = await page.evaluate(
    async ({ config, scene }) => {
      const inventory = await window.dex.call("mcpConnect", config);
      try {
        let sceneInspected = false;
        if (scene) {
          const info = await window.dex.call("mcpCall", {
            url: config,
            name: "get_scene_info",
            args: { user_prompt: "Read the factory-startup scene inventory." },
          });
          if (info?.isError || !JSON.stringify(info).includes("Cube"))
            throw Error("Factory Cube missing from scene result.");
          sceneInspected = true;
        }
        return { tools: inventory.tools.length, sceneInspected };
      } finally {
        await window.dex.call("mcpClose", config);
      }
    },
    { config, scene: process.env.DEX_TEST_BLENDER_SCENE === "1" },
  );
  assert.ok(report.tools > 0);
  console.log("PASS external game MCP handshake", report);
} finally {
  if (app) await app.close();
  await fs.rm(dir, {
    recursive: true,
    force: true,
    maxRetries: 5,
    retryDelay: 200,
  });
}

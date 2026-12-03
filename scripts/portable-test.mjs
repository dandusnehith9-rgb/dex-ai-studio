import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const dir = await mkdtemp(path.join(os.tmpdir(), "dex-portable-"));
const proc = spawn(
  path.resolve("release/DEX-AI-Studio-Portable.exe"),
  ["--remote-debugging-port=0", `--user-data-dir=${dir}`],
  { env: { ...process.env, DEX_DATA_DIR: dir }, stdio: "ignore" },
);
const exit = once(proc, "exit");
let browser;
try {
  let port;
  for (let i = 0; i < 400 && !port; i++) {
    if (proc.exitCode !== null)
      throw Error(`Portable launcher exited ${proc.exitCode}`);
    try {
      port = (
        await readFile(path.join(dir, "DevToolsActivePort"), "utf8")
      ).split(/\r?\n/)[0];
    } catch {
      await delay(250);
    }
  }
  assert.ok(port, "No browser debugging endpoint opened");
  browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const page = browser.contexts()[0].pages()[0];
  await page.getByText("Connect your first model", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Skills", exact: true }).click();
  await page.getByPlaceholder("Title", { exact: true }).fill("Portable smoke");
  await page
    .locator("textarea")
    .fill(
      "---\nname: portable\ndescription: Smoke test\n---\nReview the selected source.",
    );
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page
    .getByRole("button", { name: "Portable smoke", exact: true })
    .waitFor();
  console.log(
    "PASS portable wrapper launched; skill saved and read from SQLite",
  );
  await page.evaluate(() => window.close()).catch(() => {});
} finally {
  await browser?.close().catch(() => {});
  if (proc.exitCode === null)
    await Promise.race([exit, delay(5000, undefined, { ref: false })]);
  if (proc.exitCode === null) proc.kill();
  await rm(dir, {
    recursive: true,
    force: true,
    maxRetries: 8,
    retryDelay: 250,
  });
}

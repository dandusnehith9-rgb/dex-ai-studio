import { spawn, execFileSync } from "node:child_process";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const dir = await realpath(await mkdtemp(path.join(os.tmpdir(), "dex-portable-")));
const probe = createServer();
probe.listen(0, "127.0.0.1");
await once(probe, "listening");
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const proc = spawn(
  path.resolve("release/DEX-AI-Studio-Portable.exe"),
  [`--remote-debugging-port=${port}`, `--user-data-dir=${dir}`],
  { env: { ...process.env, DEX_DATA_DIR: dir }, stdio: "ignore" },
);
const exit = once(proc, "exit");
let browser;
try {
  let ready = false;
  for (let i = 0; i < 400 && !ready; i++) {
    if (proc.exitCode !== null)
      throw Error(`Portable launcher exited ${proc.exitCode}`);
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`, {signal:AbortSignal.timeout(1000)});
      ready = (await response.json()).some(target => target.type === "page" && target.url.startsWith("file:"));
    } catch {
      // The portable wrapper must unpack before Chromium can listen.
    }
    if (!ready) await delay(250);
  }
  assert.ok(ready, "Portable window did not expose its local debugging endpoint");
  browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const page = browser.contexts()[0].pages()[0];
  try {
    await page.getByText("Connect your first model", { exact: true }).waitFor();
  } catch (error) {
    console.error("Portable startup:", page.url(), (await page.locator("body").innerText()).slice(0,2000));
    throw error;
  }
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
  if (proc.exitCode === null) {
    // Terminate only this test's launcher and its extracted Electron children.
    execFileSync("taskkill.exe", ["/PID",String(proc.pid),"/T","/F"],{stdio:"ignore"});
    await exit;
  }
  await rm(dir, {
    recursive: true,
    force: true,
    maxRetries: 8,
    retryDelay: 250,
  });
}

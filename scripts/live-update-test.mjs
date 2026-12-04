// Pass the executable of an updater-enabled, older test build in an isolated
// directory. This test really downloads and installs the latest public release.
import { spawn, execFileSync } from "node:child_process";
import { createServer } from "node:net";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { chromium } from "playwright";

const [target, edition] = process.argv.slice(2);
const temp = await fs.realpath(os.tmpdir());
if (
  !target ||
  !["Portable", "Setup"].includes(edition) ||
  !path.relative(temp, await fs.realpath(target)).startsWith("dex-upgrade-")
)
  throw Error("Use an isolated dex-upgrade-* fixture inside TEMP.");
const profile = await fs.mkdtemp(path.join(temp, "dex-upgrade-profile-"));
const server = createServer();
server.listen(0, "127.0.0.1");
await once(server, "listening");
const port = server.address().port;
await new Promise((resolve) => server.close(resolve));
const processEnv = { ...process.env, DEX_DATA_DIR: profile };
const original = spawn(target, [`--remote-debugging-port=${port}`], {
  env: processEnv,
  stdio: "ignore",
});
const exited = once(original, "exit");
let browser;
try {
  let endpoint = false;
  for (let i = 0; i < 240 && !endpoint; i++) {
    if (original.exitCode !== null)
      throw Error("Fixture exited during startup.");
    try {
      endpoint = (
        await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
      ).some((t) => t.url.startsWith("file:"));
    } catch {
      /* Still extracting. */
    }
    if (!endpoint) await delay(250);
  }
  assert.ok(endpoint);
  browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const page = browser.contexts()[0].pages()[0];
  await page
    .getByRole("button", { name: "Install update", exact: true })
    .waitFor();
  const version = await page.evaluate(async () => {
    const state = await window.dex.call("updateState");
    await window.dex.call("note", {
      id: crypto.randomUUID(),
      title: "Upgrade persistence check",
      kind: "Knowledge Base",
      body: "Test data",
    });
    return state.version;
  });
  console.log(`Applying GitHub release ${version} to ${edition} fixture`);
  await page
    .getByRole("button", { name: "Install update", exact: true })
    .click();
  await page.getByText(`Downloading ${version}`, { exact: true }).waitFor();
  await Promise.race([
    exited,
    delay(180000, undefined, { ref: false }).then(() => {
      throw Error("Source build did not exit after download");
    }),
  ]);
  // The real restarted process intentionally does not inherit debugger flags.
  execFileSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      `
    $ErrorActionPreference='Stop'
    for($i=0;$i -lt 120;$i++){
      $restarted=Get-CimInstance Win32_Process -Filter "Name='$([IO.Path]::GetFileName($env:DEX_TEST_TARGET))'" | Where-Object {$_.ExecutablePath -eq $env:DEX_TEST_TARGET -and $_.ProcessId -ne [int]$env:DEX_OLD_PID} | Select-Object -First 1
      if($restarted){
        $main=$restarted
        if($env:DEX_TEST_EDITION -eq 'Portable'){$main=Get-CimInstance Win32_Process -Filter "ParentProcessId=$($restarted.ProcessId) AND Name='DEX AI Studio.exe'" | Select-Object -First 1}
        if($main){
          $app=Get-Process -Id $main.ProcessId -ErrorAction SilentlyContinue
          if($app.MainWindowHandle -and $app.MainWindowTitle -in @('DEX AI Studio','DEX AI STUDIOS')){
            $actual=(Get-Item $main.ExecutablePath).VersionInfo.ProductVersion
            if($actual -ne $env:DEX_EXPECT_VERSION -and $actual -ne "$($env:DEX_EXPECT_VERSION).0"){throw "Wrong restarted version: $actual"}
            $null=$app.CloseMainWindow()
            if(!$app.WaitForExit(20000)){throw 'Restarted app did not close'}
            exit 0
          }
        }
      }
      Start-Sleep -Milliseconds 500
    }
    throw 'Updated application did not relaunch with a main window.'
  `,
    ],
    {
      env: {
        ...processEnv,
        DEX_TEST_TARGET: target,
        DEX_OLD_PID: String(original.pid),
        DEX_EXPECT_VERSION: version,
        DEX_TEST_EDITION: edition,
      },
      stdio: "inherit",
      timeout: 150000,
    },
  );
  const db = new DatabaseSync(path.join(profile, "studio.sqlite"), {
    readOnly: true,
  });
  try {
    assert.ok(
      db
        .prepare("SELECT id FROM notes WHERE title=?")
        .get("Upgrade persistence check"),
    );
  } finally {
    db.close();
  }
  console.log(
    `PASS ${edition} banner, download, verification, replacement, relaunch into ${version} and profile persistence`,
  );
} finally {
  await browser?.close().catch(() => {});
  if (original.exitCode === null)
    execFileSync("taskkill.exe", ["/PID", String(original.pid), "/T", "/F"], {
      stdio: "ignore",
    });
  await fs.rm(profile, {
    recursive: true,
    force: true,
    maxRetries: 5,
    retryDelay: 300,
  });
}

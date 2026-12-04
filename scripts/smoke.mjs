import { _electron as electron } from "playwright";
import { createServer } from "node:http";
import { once } from "node:events";
import { mkdtemp, mkdir, readFile, realpath, rm } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
const dir = await realpath(await mkdtemp(path.join(os.tmpdir(), "dex-smoke-")));
const workspace = path.join(dir, "workspace");
let commandResultSeen = false;
await mkdir(workspace);
const server = createServer(async (req, res) => {
  if (req.url === "/v1/models") {
    res.setHeader("content-type", "application/json");
    return res.end(JSON.stringify({ data: [{ id: "fixture-model" }] }));
  }
  if (req.url !== "/v1/chat/completions") {
    res.writeHead(404);
    return res.end();
  }
  res.writeHead(200, { "content-type": "text/event-stream" });
  let raw = "";
  for await (const part of req) raw += part;
  const request = JSON.parse(raw);
  const starterTest = JSON.stringify(request.messages).includes(
    "Smoke conversation",
  );
  const commandTest = JSON.stringify(request.messages).includes(
    "Check command environment",
  );
  if (
    commandTest &&
    request.messages.some(
      (m) =>
        m.role === "tool" && JSON.stringify(m.content).includes("smoke-cmd-ok"),
    )
  )
    commandResultSeen = true;
  const results = request.messages.filter((m) => m.role === "tool");
  if (
    request.tools &&
    (!results.length || (starterTest && results.length < 10))
  ) {
    const action = starterTest
      ? results.length > 0 && results.length < 9
        ? {
            name: "list_files",
            arguments: JSON.stringify({ directory: "demo" }),
          }
        : results.length
          ? {
              name: "run_workspace_command",
              arguments: JSON.stringify({
                command:
                  "Get-Content 'demo/src/agent.txt' | Set-Content 'verified.txt'",
              }),
            }
          : {
              name: "create_file",
              arguments: JSON.stringify({
                file: "demo/src/agent.txt",
                content: "starter verified",
              }),
            }
      : commandTest
        ? {
            name: "run_workspace_command",
            arguments: JSON.stringify({
              command:
                "if (Test-Path -LiteralPath agent.txt) { Write-Output 'smoke-cmd-ok' }",
            }),
          }
        : {
            name: "create_file",
            arguments: JSON.stringify({
              file: "agent.txt",
              content: "verified by tool",
            }),
          };
    res.write(
      `data: ${JSON.stringify({ id: "test", model: "fixture-model", choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: "call_" + results.length, type: "function", function: action }] }, finish_reason: "tool_calls" }] })}\n\n`,
    );
    return res.end("data: [DONE]\n\n");
  }
  for (const [text, finish] of [
    ["Verified ", null],
    ["stream", "stop"],
  ])
    res.write(
      `data: ${JSON.stringify({ id: "test", model: "fixture-model", choices: [{ index: 0, delta: { content: text }, finish_reason: finish }] })}\n\n`,
    );
  res.end("data: [DONE]\n\n");
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const executablePath = path.resolve(
  process.env.DEX_TEST_EXE || "release/win-unpacked/DEX AI Studio.exe",
);
const launch = () =>
  electron.launch({
    executablePath,
    args: process.env.DEX_TEST_DEV ? ["."] : [],
    env: { ...process.env, DEX_DATA_DIR: dir },
    timeout: 40000,
  });
let app;
try {
  app = await launch();
  let page = await app.firstWindow();
  await page.getByText("Connect your first model", { exact: true }).waitFor();
  if (process.env.DEX_SCREENSHOT) {
    await mkdir("docs", { recursive: true });
    await page.screenshot({ path: "docs/home.png" });
  }
  await page.keyboard.press("Control+k");
  await page.getByLabel("Find page or session").fill("Developer Bench");
  await page.getByLabel("Find page or session").press("Enter");
  await page.getByLabel("Operation").selectOption("Color contrast");
  await page.getByLabel("Input", { exact: true }).fill("#ffffff #000000");
  await page.getByRole("button", { name: "Run locally" }).click();
  await page.waitForFunction(() =>
    document.querySelector("textarea[readonly]")?.value.includes("21.00:1"),
  );
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await page.getByRole("button", { name: "Set up AI provider" }).click();
  await page
    .getByLabel("API endpoint")
    .fill(`http://127.0.0.1:${server.address().port}/v1`);
  await page.getByRole("button", { name: "Discover models" }).click();
  await page.getByText("Connected • 1 models").waitFor();
  await page.getByRole("button", { name: "Save configuration" }).click();
  await page.getByText("Configuration saved.").waitFor();
  await app.evaluate(({ dialog }) => {
    let lists = 0;
    dialog.showMessageBox = async (win, options) => {
      if (options.message.includes("requests list files")) {
        if (++lists > 1) throw Error("Workspace grant prompted twice");
        return { response: 2, checkboxChecked: false };
      }
      return { response: 1, checkboxChecked: false };
    };
  });
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await page
    .getByLabel("Start a session", { exact: true })
    .fill("Smoke conversation");
  await page
    .getByRole("button", { name: "Start session", exact: true })
    .click();
  await page.getByText("Conversation actions", { exact: true }).waitFor();
  await page.getByText("Verified stream", { exact: true }).waitFor();
  assert.equal(
    (
      await readFile(path.join(dir, "Workspaces/Starter/verified.txt"), "utf8")
    ).trim(),
    "starter verified",
  );
  await app.close();
  app = await launch();
  page = await app.firstWindow();
  await page.getByRole("button", { name: /Smoke conversation/ }).click();
  const grants = await page.evaluate(() => window.dex.call("workspaceTrust"));
  assert.equal(grants.length, 1);
  await page.evaluate(
    (key) => window.dex.call("revokeWorkspaceTrust", key),
    grants[0].key,
  );
  assert.deepEqual(
    await page.evaluate(() => window.dex.call("workspaceTrust")),
    [],
  );
  await page.getByText("Verified stream", { exact: true }).waitFor();
  await app.evaluate(({ dialog }, root) => {
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: [root],
    });
    dialog.showMessageBox = async () => ({
      response: 1,
      checkboxChecked: false,
    });
  }, workspace);
  await page
    .getByRole("button", { name: "Coding Workspace", exact: true })
    .click();
  await page.getByRole("button", { name: "Open folder", exact: true }).click();
  await page.getByText(workspace, { exact: true }).waitFor();
  await page.getByPlaceholder("New relative file path").fill("smoke.txt");
  await page.getByRole("button", { name: "New file", exact: true }).click();
  await page.getByRole("button", { name: "Save file", exact: true }).click();
  await page
    .locator(".files")
    .getByText("smoke.txt", { exact: true })
    .waitFor();
  assert.equal(await readFile(path.join(workspace, "smoke.txt"), "utf8"), "");
  await page.evaluate(async () => {
    const id = await window.dex.call("terminal", "cmd.exe");
    if (!id) throw Error("No PTY");
    try {
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          off();
          reject(Error("No terminal output"));
        }, 10000);
        const off = window.dex.listen((e) => {
          if (e.id === id && e.text.includes("DEX42")) {
            off();
            clearTimeout(timeout);
            resolve();
          }
        });
        window.dex
          .call("termInput", { id, data: "echo DEX^42\r" })
          .catch(reject);
      });
    } finally {
      await window.dex.call("termClose", id);
    }
  });
  await page.evaluate(async () => {
    await window.dex.call("generate", {
      provider: "Ollama",
      model: "fixture-model",
      mode: "Agent",
      prompt: "Create the test file",
      job: crypto.randomUUID(),
    });
  });
  assert.equal(
    await readFile(path.join(workspace, "agent.txt"), "utf8"),
    "verified by tool",
  );
  await page.getByRole("button", { name: "Model Arena", exact: true }).click();
  await page.evaluate(() =>
    window.dex.call("generate", {
      provider: "Ollama",
      model: "fixture-model",
      mode: "Agent",
      prompt: "Check command environment",
      job: crypto.randomUUID(),
    }),
  );
  assert.ok(commandResultSeen, "PowerShell output reached the model");
  await page.getByPlaceholder("Comparison prompt").fill("Compare");
  await page.locator(".grid select").nth(1).selectOption("Ollama");
  await page.getByRole("button", { name: "Run comparison" }).click();
  await page.getByText("Verified stream", { exact: true }).nth(1).waitFor();
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = async () => ({
      response: 0,
      checkboxChecked: false,
    });
  });
  assert.equal(
    await page.evaluate(() =>
      window.dex.call("fileAction", { op: "delete", file: "agent.txt" }),
    ),
    false,
  );
  assert.equal(
    await readFile(path.join(workspace, "agent.txt"), "utf8"),
    "verified by tool",
  );
  const secret = randomUUID(),
    profile = {
      provider: "Custom OpenAI",
      model: "fixture-model",
      url: `http://127.0.0.1:${server.address().port}/v1`,
    };
  await page.evaluate((p) => window.dex.call("profile", p), {
    ...profile,
    key: secret,
  });
  const db = new DatabaseSync(path.join(dir, "studio.sqlite"), {
    readOnly: true,
  });
  try {
    const stored = db
      .prepare("SELECT secret FROM profiles WHERE provider=?")
      .get(profile.provider).secret;
    assert.ok(stored && stored !== secret && !stored.includes(secret));
  } finally {
    db.close();
  }
  const safe = await page.evaluate(() => window.dex.call("state"));
  assert.ok(!JSON.stringify(safe).includes(secret));
  await page.evaluate((p) => window.dex.call("profile", p), {
    ...profile,
    url: profile.url + "/changed",
  });
  const changed = await page.evaluate(() => window.dex.call("state"));
  assert.equal(
    changed.profiles.find((p) => p.provider === profile.provider).hasKey,
    false,
  );
  console.log(
    "PASS startup, discovery, streaming, restart persistence, Monaco file creation, Windows PTY, agent tool call, arena comparison, denied deletion, encrypted key and endpoint binding:",
    executablePath,
  );
} finally {
  if (app) await app.close().catch(() => {});
  server.close();
  await rm(dir, {
    recursive: true,
    force: true,
    maxRetries: 5,
    retryDelay: 200,
  });
}

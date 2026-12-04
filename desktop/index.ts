import {
  app,
  BrowserWindow,
  shell,
  dialog,
  ipcMain,
  safeStorage,
  session,
} from "electron";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { existsSync, realpathSync } from "node:fs";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import { execFile, spawn } from "node:child_process";
import { Updates, type Edition } from "./updates";
import { workspaceCommand } from "./workspace-command";
import { trustKey } from "./trust";
import { promisify } from "node:util";
import { z } from "zod";
import { streamText, tool, stepCountIs } from "ai";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { mcpConfig, transport } from "./mcp";
import { intents, route } from "../src/router";
import {
  defaults,
  type Provider,
  type Message,
  type Chat,
} from "../src/shared";
import { openStore } from "./store";
import { resolveFile, resolveNewFile, endpoint } from "./guard";
import { model, discover, inspectModel, providerFailure } from "./providers";
import { documentText, extensions } from "./documents";
import { speech, speechModels } from "./speech";
import { semanticSearch } from "./embeddings";
import type { IPty } from "node-pty";

const ui = path.join(__dirname, "../ui/index.html");
const uiURL = pathToFileURL(ui).href;
function canonicalPage(file: string) {
  if (!app.isPackaged) return realpathSync.native(file);
  const suffix = path.join("dist", "ui", "index.html");
  const archive = path.resolve(file, "../../..");
  if (
    path.relative(archive, file) !== suffix ||
    path.basename(archive) !== "app.asar"
  )
    return undefined;
  return path.join(realpathSync.native(archive), suffix);
}
function isStudioPage(url: string) {
  if (url === uiURL) return true;
  try {
    const candidate = new URL(url);
    if (
      candidate.protocol !== "file:" ||
      candidate.host ||
      candidate.search ||
      candidate.hash
    )
      return false;
    // The NSIS launcher can supply an 8.3 alias for the same installation.
    const resolved = canonicalPage(fileURLToPath(candidate));
    return resolved !== undefined && resolved === canonicalPage(ui);
  } catch {
    return false;
  }
}
const str = z.string().max(200000),
  short = z.string().trim().min(1).max(1024);
const provider = z.enum(Object.keys(defaults) as [Provider, ...Provider[]]);
const selection = z.object({ provider, model: short });
if (process.env.DEX_DATA_DIR)
  app.setPath("userData", path.resolve(process.env.DEX_DATA_DIR));
const run = promisify(execFile);
let win: BrowserWindow;
let updates: Updates;
let updateTimer: NodeJS.Timeout | undefined;
let store: ReturnType<typeof openStore>;
const jobs = new Map<string, AbortController>(),
  activeChats = new Set<string>();
const clients = new Map<string, Client>(),
  terminals = new Map<string, IPty>();
function emit(id: string, text: string) {
  if (!win.isDestroyed()) win.webContents.send("dex:event", { id, text });
}
function key(p: Provider) {
  const { secret, url } = store.profile(p);
  if (!secret && p === "DEX DEV AI" && endpoint(url) === defaults[p])
    return process.env.DEX_DEV_AI_KEY || "";
  return secret ? safeStorage.decryptString(Buffer.from(secret, "base64")) : "";
}
async function approve(title: string, detail: string) {
  return (
    (
      await dialog.showMessageBox(win, {
        type: "question",
        title: "DEX AI STUDIOS • Permission",
        message: title,
        detail: detail.slice(0, 10000),
        buttons: ["Deny", "Allow once"],
        defaultId: 0,
        cancelId: 0,
      })
    ).response === 1
  );
}
async function list(root: string, dir: string) {
  const entries = await fs.readdir(await resolveFile(root, dir), {
    withFileTypes: true,
  });
  return entries
    .filter(
      (e) =>
        !e.name.startsWith(".") &&
        e.name !== "node_modules" &&
        !e.isSymbolicLink(),
    )
    .slice(0, 1500)
    .map((e) => ({ name: e.name, dir: e.isDirectory() }));
}
async function read(root: string, file: string) {
  const dest = await resolveFile(root, file);
  if ((await fs.stat(dest)).size > 500000)
    throw Error("Text files are limited to 500 KB.");
  const text = await fs.readFile(dest, "utf8");
  if (text.includes("\0")) throw Error("Binary file; choose a text document.");
  return text;
}
async function generate(input: unknown) {
  const a = selection
    .extend({
      job: z.string().uuid(),
      chat: z.string().uuid().optional(),
      prompt: short.max(200000).or(str.min(1)),
      mode: z.enum(["Chat", "Assistant", "Agent", "Coding", "Research"]),
      context: str.optional(),
      private: z.boolean().default(false),
      image: z
        .string()
        .max(4000000)
        .regex(/^data:image\/(?:png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/)
        .optional(),
    })
    .parse(input);
  if (jobs.size >= 8 || jobs.has(a.job) || (a.chat && activeChats.has(a.chat)))
    throw Error("Generation already running or concurrency limit reached.");
  const root = store.setting("workspace"),
    p = { ...store.profile(a.provider), model: a.model };
  const messages: Message[] = a.chat ? store.messages(a.chat) : [];
  if (a.private) route("", "Private", { Private: p }, [p]);
  if (a.chat) {
    store.db
      .prepare("UPDATE chats SET provider=?,model=?,mode=? WHERE id=?")
      .run(p.provider, p.model, a.mode, a.chat);
    store.append(a.chat, "user", a.prompt, a.image);
    activeChats.add(a.chat);
  }
  messages.push({ role: "user", content: a.prompt, image: a.image });
  const controller = new AbortController();
  jobs.set(a.job, controller);
  const signal = AbortSignal.any([
    controller.signal,
    AbortSignal.timeout(
      ["Agent", "Coding"].includes(a.mode) ? 15 * 60000 : 180000,
    ),
  ]);
  const limit = a.mode === "Assistant" ? 2 : 40;
  async function permission(name: string, detail: string, command?: string) {
    emit(a.job + ":log", `Requested ${name}\n`);
    const scope = trustKey(root, p.provider, p.url, p.model, name, command);
    const title = `${p.provider} / ${p.model} requests ${name}`;
    let status = "denied";
    if (scope && store.setting(scope) === "allow") status = "remembered";
    else if (scope) {
      const choice = await dialog.showMessageBox(win, {
        type: "question",
        message: title,
        title: "DEX AI STUDIOS permissions",
        detail: `${root}\n${detail}\n\nAlways allow remembers "${command || name}" for this folder and this model at ${p.url}. Revoke in Settings.`,
        buttons: ["Deny", "Allow once", "Always allow here"],
        defaultId: 0,
        cancelId: 0,
      });
      signal.throwIfAborted();
      if (choice.response === 2) {
        store.set(scope, "allow");
        status = "remembered";
      } else if (choice.response === 1) status = "allowed";
    } else if (await approve(title, `${root}\n${detail}`)) status = "allowed";
    signal.throwIfAborted();
    store.db
      .prepare("INSERT INTO executions(chat,tool,status) VALUES(?,?,?)")
      .run(a.chat ?? "", name, status);
    if (status === "denied") throw Error("User denied permission.");
    if (status === "remembered")
      emit(a.job + ":log", `Using saved workspace approval: ${name}\n`);
  }
  let output = "";
  const actions: string[] = [];
  let steps = 0;
  try {
    const tools = {
      run_workspace_command: tool({
        description:
          "Propose one non-interactive Windows PowerShell command in the selected workspace. The user reviews the exact command before each run. Inspect stdout, stderr and exitCode; commands time out after 60 seconds.",
        inputSchema: z.object({
          command: z
            .string()
            .trim()
            .min(1)
            .max(2000)
            .refine(
              (s) => !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(s),
              "Use a single visible line of PowerShell.",
            ),
        }),
        execute: async ({ command }) => {
          const cwd = await resolveFile(root, "");
          await permission(
            "run PowerShell",
            `Working directory: ${cwd}\nRuns as your Windows user. Output goes to ${p.provider}.\n\n${command}`,
            command,
          );
          emit(a.job + ":log", `PS> ${command}\n`);
          const result = await workspaceCommand(command, cwd, signal);
          emit(
            a.job + ":log",
            `${result.stdout}\n${result.stderr}\nExit ${result.exitCode}${result.truncated ? " (output shortened)" : ""}\n`,
          );
          return result;
        },
      }),
      list_files: tool({
        description: "List a workspace directory.",
        inputSchema: z.object({ directory: z.string() }),
        execute: async ({ directory }) => {
          await permission("list files", directory);
          return list(root, directory);
        },
      }),
      read_file: tool({
        description: "Read a workspace text file.",
        inputSchema: z.object({ file: short }),
        execute: async ({ file }) => {
          await permission("send file to model", file);
          return read(root, file);
        },
      }),
      create_file: tool({
        description:
          "Create a new text file using a workspace-relative path. Missing parent directories are created; existing files cannot be overwritten.",
        inputSchema: z.object({ file: short, content: str.max(8000) }),
        execute: async ({ file, content }) => {
          await permission("create file", `${file}\n${content}`);
          const dest = await resolveNewFile(root, file);
          await fs.writeFile(dest, content, { flag: "wx" });
          return { verified: (await read(root, file)) === content };
        },
      }),
      replace_text: tool({
        description:
          "Propose an exact replacement in one file. The original text must match once.",
        inputSchema: z.object({
          file: short,
          before: str.min(1).max(3500),
          after: str.max(3500),
        }),
        execute: async ({ file, before, after }) => {
          const original = await read(root, file);
          if (original.split(before).length !== 2)
            throw Error("Expected one exact match.");
          await permission(
            "edit file",
            `${file}\nRemove:\n${before}\nInsert:\n${after}`,
          );
          if ((await read(root, file)) !== original)
            throw Error("File changed before approval.");
          const updated = original.replace(before, () => after);
          await fs.writeFile(await resolveFile(root, file), updated);
          return { verified: (await read(root, file)) === updated };
        },
      }),
      run_project_check: tool({
        description:
          "Run a project's npm test, lint or build script in the selected workspace.",
        inputSchema: z.object({ script: z.enum(["test", "lint", "build"]) }),
        execute: async ({ script }) => {
          const cwd = await resolveFile(root, "");
          const manifest = JSON.parse(await read(cwd, "package.json"));
          if (typeof manifest.scripts?.[script] !== "string")
            throw Error("Script is not defined.");
          await permission(
            "run project script",
            `npm run ${script}\n${manifest.scripts[script]}\nThis executes project code as your Windows user. Output will be sent to ${p.provider}.`,
          );
          const { stdout, stderr } = await run(
            "cmd.exe",
            ["/d", "/c", `npm.cmd run ${script}`],
            {
              cwd,
              timeout: 45000,
              signal,
              maxBuffer: 256000,
              windowsHide: true,
              env: {
                PATH: process.env.PATH,
                SystemRoot: process.env.SystemRoot,
                TEMP: process.env.TEMP,
                ComSpec: process.env.ComSpec,
              },
            },
          );
          return (stdout + stderr).slice(-10000);
        },
      }),
      inspect_mcp: tool({
        description: "List tools on user-connected MCP servers.",
        inputSchema: z.object({}),
        execute: async () => {
          await permission(
            "inspect MCP catalogue",
            "Connected tool descriptions will be sent to the model.",
          );
          return Promise.all(
            [...clients].map(async ([url, client]) => ({
              url,
              tools: (await client.listTools()).tools,
            })),
          );
        },
      }),
      call_mcp: tool({
        description: "Request one named tool on a connected server.",
        inputSchema: z.object({
          url: short,
          name: short,
          args: z.record(z.string(), z.unknown()),
        }),
        execute: async ({ url, name, args }) => {
          const client = clients.get(url);
          if (!client) throw Error("Server not connected.");
          await permission(
            "call MCP tool",
            `${url}\n${name}\n${JSON.stringify(args)}\nThe result will be sent to ${p.provider}.`,
          );
          return client.callTool({ name, arguments: args }, undefined, {
            signal,
            timeout: 30000,
          });
        },
      }),
    };
    const result = streamText({
      model: model(p, key(p.provider)),
      messages: messages.map((m) =>
        m.role === "user" && m.image
          ? {
              role: "user",
              content: [
                { type: "text", text: m.content },
                { type: "image", image: m.image },
              ],
            }
          : { role: m.role, content: m.content },
      ),
      abortSignal: signal,
      maxRetries: 2,
      system: `You are DEX AI STUDIOS. ${["Agent", "Coding", "Assistant"].includes(a.mode) ? "This desktop session supplies real workspace tools. When the user asks for a file, use create_file with its relative path and actual contents. To edit, read_file then replace_text. To run a command, call run_workspace_command with PowerShell. The desktop requests permission; never treat consent as granted in advance. Inspect tool results, exit codes and errors. Report what actually happened; do not claim an action was impossible without trying an appropriate available tool. Respect denials." : a.mode === "Research" ? "Analyze supplied sources. Cite only sources you have actually seen." : "This is text-only Chat. For file or command requests, explain that Agent mode supplies workspace tools."}${a.context ? "\nUser-selected reference material:\n" + a.context : ""}`,
      ...(["Agent", "Assistant", "Coding"].includes(a.mode)
        ? { tools, stopWhen: stepCountIs(limit) }
        : {}),
    });
    for await (const part of result.fullStream) {
      if (part.type === "start-step") {
        steps++;
        emit(a.job + ":log", `Step ${steps} of ${limit}\n`);
      }
      if (part.type === "error") {
        const e = part.error as {
          statusCode?: number;
          message?: string;
        } | null;
        if (e?.statusCode) throw Error(providerFailure(e.statusCode, "Chat"));
        throw Error(
          `Stream interrupted: ${e?.message || "Invalid provider response"}`,
        );
      }
      if (part.type === "tool-result" || part.type === "tool-error") {
        let detail =
          part.type === "tool-error" ? "failed" : "returned a result";
        if (
          part.type === "tool-result" &&
          part.output &&
          typeof part.output === "object"
        ) {
          if ("exitCode" in part.output)
            detail = `exit ${part.output.exitCode}`;
          if ("verified" in part.output)
            detail = part.output.verified ? "verified" : "verification failed";
        }
        const input = part.input as
          { file?: unknown; directory?: unknown } | undefined;
        const target = input?.file ?? input?.directory;
        const entry = `${part.toolName}${typeof target === "string" ? ` (${target.slice(0, 256)})` : ""}: ${detail}`;
        actions.push(entry);
        emit(a.job + ":log", entry + "\n");
      }
      if (part.type === "text-delta") {
        output += part.text;
        emit(a.job, part.text);
      }
    }
    signal.throwIfAborted();
    if (steps >= limit && (await result.finishReason) === "tool-calls")
      output += "\n\nPaused at the step limit. Choose Continue work to resume.";
    if (!output && actions.length)
      output = `Workspace tool results:\n${actions.map((s) => "- " + s).join("\n")}`;
    if (!output)
      throw Error(
        "Provider returned neither text nor a tool result. Select a model that supports tool calls for Agent mode.",
      );
    const usage = await result.totalUsage;
    return {
      tokens: usage.totalTokens ?? null,
      actions,
      inputTokens: usage.inputTokens ?? null,
      outputTokens: usage.outputTokens ?? null,
    };
  } catch (error) {
    if (a.chat)
      output += `\n\nTurn interrupted: ${controller.signal.aborted ? "stopped by user" : signal.aborted ? "time limit reached" : "request failed"}.`;
    throw error;
  } finally {
    if (a.chat) {
      activeChats.delete(a.chat);
      if (actions.length && !output.startsWith("Workspace tool results:"))
        output +=
          "\n\nWorkspace checkpoint:\n" +
          actions
            .slice(-40)
            .map((s) => "- " + s)
            .join("\n");
      if (output) store.append(a.chat, "assistant", output);
    }
    jobs.delete(a.job);
  }
}
async function handle(action: string, input: unknown) {
  const root = store.setting("workspace");
  switch (action) {
    case "workspaceTrust":
      return store.db
        .prepare(
          "SELECT key FROM settings WHERE key LIKE 'workspace-trust:%' ORDER BY key",
        )
        .all()
        .map((r) => ({
          key: r.key,
          scope: JSON.parse(String(r.key).slice("workspace-trust:".length)),
        }));
    case "revokeWorkspaceTrust": {
      const k = z.string().startsWith("workspace-trust:").parse(input);
      store.db.prepare("DELETE FROM settings WHERE key=?").run(k);
      return;
    }
    case "openCompanion": {
      const name = z.enum(["Reporter", "Vault"]).parse(input);
      const file = path.join(
        app.isPackaged
          ? path.dirname(process.execPath)
          : path.resolve("dist/updater"),
        `DEX-AI-Studio-${name}.exe`,
      );
      const error = await shell.openPath(file);
      if (error) throw Error(error);
      return;
    }
    case "updateState":
      return updates.state;
    case "checkUpdates":
      return updates.check();
    case "installUpdate":
      return updates.apply();
    case "cancelUpdate":
      return updates.cancel();
    case "state":
      return {
        profiles: store.profiles(),
        chats: store.chats(),
        notes: await store.notes(),
        workspace: root,
        defaultProvider: store.setting("defaultProvider"),
        rules: JSON.parse(store.setting("routes") || "{}"),
        projects: store.projects(),
        projectId: store.setting("project"),
      };
    case "saveProject": {
      const a = z
        .object({
          id: z.string().uuid(),
          name: short,
          instructions: str,
          provider,
          model: z.string().max(1024),
          entries: z.array(z.string().uuid()).max(30),
        })
        .parse(input);
      let folder = store.projects().find((p) => p.id === a.id)?.folder;
      if (!folder) {
        const d = await dialog.showOpenDialog(win, {
          title: "Choose project folder",
          properties: ["openDirectory"],
        });
        if (d.canceled) return;
        folder = await fs.realpath(d.filePaths[0]);
      }
      store.db
        .prepare(
          "INSERT INTO projects VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,instructions=excluded.instructions,provider=excluded.provider,model=excluded.model,entries=excluded.entries",
        )
        .run(
          a.id,
          a.name,
          folder,
          a.instructions,
          a.provider,
          a.model,
          JSON.stringify(a.entries),
        );
      return;
    }
    case "activateProject": {
      const p = store.projects().find((p) => p.id === short.parse(input));
      if (!p) throw Error("Unknown project.");
      await fs.access(p.folder);
      store.set("workspace", p.folder);
      store.set("project", p.id);
      return;
    }
    case "retrieve": {
      const q = short
        .parse(input)
        .match(/[\p{L}\p{N}_]+/gu)
        ?.slice(0, 12);
      if (!q?.length) return [];
      return store.db
        .prepare(
          "SELECT title,snippet(documents,2,'','',' … ',40) AS excerpt FROM documents WHERE documents MATCH ? ORDER BY rank LIMIT 8",
        )
        .all(q.map((t) => `"${t}"`).join(" OR "));
    }
    case "semanticSearch": {
      const a = z
        .object({
          query: short,
          model: short,
          provider: z.enum(["Ollama", "LM Studio", "llama.cpp", "vLLM"]),
        })
        .parse(input);
      return semanticSearch(
        store.db,
        (await store.notes()).filter((n) => n.kind === "Knowledge Base"),
        store.profile(a.provider).url,
        a.model,
        a.query,
      );
    }
    case "rule": {
      const a = selection.extend({ intent: z.enum(intents) }).parse(input);
      route("", a.intent, { [a.intent]: a }, store.profiles());
      store.set(
        "routes",
        JSON.stringify({
          ...JSON.parse(store.setting("routes") || "{}"),
          [a.intent]: { model: a.model, provider: a.provider },
        }),
      );
      return;
    }
    case "researchSources": {
      const q = short.parse(input),
        u = new URL("https://api.crossref.org/works");
      u.searchParams.set("query.bibliographic", q);
      u.searchParams.set("rows", "8");
      u.searchParams.set("select", "title,DOI,published,container-title");
      const r = await fetch(u, {
        redirect: "error",
        signal: AbortSignal.timeout(20000),
      });
      if (!r.ok) throw Error(`Crossref HTTP ${r.status}`);
      const data = await r.json();
      return data.message.items.map(
        (v: {
          title?: string[];
          DOI: string;
          "container-title"?: string[];
        }) => ({
          title: v.title?.[0] || v.DOI,
          source: v["container-title"]?.[0] || "Crossref",
          url: `https://doi.org/${v.DOI}`,
        }),
      );
    }
    case "saveText": {
      const a = z.object({ title: short, body: str }).parse(input);
      const d = await dialog.showSaveDialog(win, {
        defaultPath: a.title.replace(/[<>:"/\\|?*]/g, "_").slice(0, 90) + ".md",
      });
      if (d.filePath) await fs.writeFile(d.filePath, a.body);
      return;
    }
    case "defaultProvider":
      store.set("defaultProvider", provider.parse(input));
      return;
    case "profile": {
      const a = z
        .object({
          provider,
          url: short,
          model: z.string().max(1024),
          key: z.string().max(16000).optional(),
        })
        .parse(input);
      const url = endpoint(a.url),
        old = store.profile(a.provider);
      let secret = old.url === url ? old.secret : null;
      if (a.key !== undefined) {
        if (a.key && !safeStorage.isEncryptionAvailable())
          throw Error("Windows credential encryption unavailable.");
        secret = a.key
          ? safeStorage.encryptString(a.key).toString("base64")
          : null;
      }
      store.db
        .prepare("INSERT OR REPLACE INTO profiles VALUES(?,?,?,?)")
        .run(a.provider, url, a.model, secret ?? null);
      return;
    }
    case "discover": {
      const p = provider.parse(input);
      return discover(store.profile(p), key(p));
    }
    case "detectLocal": {
      const p = z.enum(["Ollama", "LM Studio"]).parse(input);
      let url = defaults[p];
      if (p === "LM Studio") {
        try {
          const status = JSON.parse(
            (
              await run("lms.exe", ["server", "status", "--json"], {
                timeout: 4000,
                windowsHide: true,
              })
            ).stdout,
          );
          if (
            status.running &&
            Number.isInteger(status.port) &&
            status.port > 0 &&
            status.port < 65536
          )
            url = `http://127.0.0.1:${status.port}/v1`;
        } catch {
          /* Check the default port when the CLI isn't installed. */
        }
      } else if (process.env.OLLAMA_HOST) {
        const host = process.env.OLLAMA_HOST,
          base = new URL(host.includes("://") ? host : `http://${host}`);
        if (["localhost", "127.0.0.1", "[::1]"].includes(base.hostname))
          url = `${base.origin}/v1`;
      }
      const ids = await discover({ provider: p, url, model: "" }, "");
      return { url, ids };
    }
    case "speechModels":
      return speechModels(store.profile("OpenAI"), key("OpenAI"));
    case "transcribe": {
      const a = z
        .object({
          model: short,
          audio: z.instanceof(Uint8Array).refine((b) => b.length <= 5000000),
        })
        .parse(input);
      return speech(store.profile("OpenAI"), key("OpenAI"), a.model, {
        audio: new Uint8Array(a.audio),
      });
    }
    case "synthesize": {
      const a = z
        .object({ model: short, text: str.min(1).max(4096) })
        .parse(input);
      return speech(store.profile("OpenAI"), key("OpenAI"), a.model, {
        text: a.text,
      });
    }
    case "workspace": {
      const d = await dialog.showOpenDialog(win, {
        properties: ["openDirectory"],
      });
      if (!d.canceled) {
        store.set("workspace", await fs.realpath(d.filePaths[0]));
        store.set("project", "");
      }
      return;
    }
    case "inspectModel": {
      const a = selection.parse(input);
      return inspectModel(
        { ...store.profile(a.provider), model: a.model },
        key(a.provider),
      );
    }
    case "image": {
      const a = selection.parse(input),
        p = { ...store.profile(a.provider), model: a.model };
      const caps = await inspectModel(p, key(a.provider));
      if (caps.vision !== true)
        throw Error(
          "This endpoint has not advertised image input for the selected model.",
        );
      const d = await dialog.showOpenDialog(win, {
        properties: ["openFile"],
        filters: [
          { name: "Image", extensions: ["png", "jpg", "jpeg", "webp"] },
        ],
      });
      if (d.canceled) return;
      const f = d.filePaths[0],
        ext = path.extname(f).toLowerCase().slice(1);
      if ((await fs.stat(f)).size > 2800000)
        throw Error("Images are limited to 2.8 MB.");
      return `data:image/${ext === "jpg" ? "jpeg" : ext};base64,${(await fs.readFile(f)).toString("base64")}`;
    }
    case "create": {
      const a = selection.extend({ title: short }).parse(input);
      return store.create(a.provider, a.model, a.title);
    }
    case "messages":
      return store.messages(short.parse(input));
    case "branch": {
      const { id, count } = z
        .object({ id: short, count: z.number().int().nonnegative() })
        .parse(input);
      const chat = store.chats().find((c) => c.id === id);
      if (!chat) throw Error("Unknown conversation.");
      return store.copy(
        chat,
        store.messages(id).slice(0, count),
        `Branch · ${chat.title}`,
      );
    }
    case "importChat": {
      const d = await dialog.showOpenDialog(win, {
        properties: ["openFile"],
        filters: [{ name: "DEX conversation", extensions: ["json"] }],
      });
      if (d.canceled) return;
      if ((await fs.stat(d.filePaths[0])).size > 4000000)
        throw Error("Conversation exceeds 4 MB.");
      const { chat, messages } = z
        .object({
          chat: selection.extend({ title: short }),
          messages: z
            .array(
              z.object({
                role: z.enum(["user", "assistant"]),
                content: str,
                image: z
                  .string()
                  .max(4000000)
                  .regex(
                    /^data:image\/(?:png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/,
                  )
                  .nullish(),
              }),
            )
            .max(5000),
        })
        .parse(JSON.parse(await fs.readFile(d.filePaths[0], "utf8")));
      return store.copy(chat, messages, chat.title);
    }
    case "manage": {
      const a = z
        .object({
          id: short,
          op: z.enum(["delete", "rename", "pin", "archive"]),
          title: short.optional(),
        })
        .parse(input);
      if (activeChats.has(a.id)) throw Error("Stop generation first.");
      if (a.op === "delete") {
        if (await approve("Delete this conversation?", a.id))
          store.db.prepare("DELETE FROM chats WHERE id=?").run(a.id);
      } else if (a.op === "rename")
        store.db
          .prepare("UPDATE chats SET title=? WHERE id=?")
          .run(a.title ?? "Conversation", a.id);
      else {
        const col = a.op === "pin" ? "pinned" : "archived";
        store.db
          .prepare(`UPDATE chats SET ${col}=1-${col} WHERE id=?`)
          .run(a.id);
      }
      return;
    }
    case "export": {
      const id = short.parse(input),
        chat = store.chats().find((c: Chat) => c.id === id);
      if (!chat) throw Error("No conversation selected.");
      const d = await dialog.showSaveDialog(win, {
        defaultPath: "conversation.json",
      });
      if (d.filePath)
        await fs.writeFile(
          d.filePath,
          JSON.stringify({ chat, messages: store.messages(id) }, null, 2),
        );
      return;
    }
    case "generate":
      return generate(input);
    case "cancel":
      jobs.get(short.parse(input))?.abort();
      return;
    case "list":
      return list(root, str.parse(input));
    case "findFiles": {
      const q = short.parse(input).toLowerCase(),
        queue = [""],
        hits: string[] = [];
      for (let i = 0; i < queue.length && i < 100 && hits.length < 100; i++) {
        for (const f of await list(root, queue[i])) {
          const name = [queue[i], f.name].filter(Boolean).join("/");
          if (f.dir) queue.push(name);
          else if (name.toLowerCase().includes(q)) hits.push(name);
        }
      }
      return hits.slice(0, 100);
    }
    case "fileAction": {
      const a = z
        .object({
          op: z.enum(["rename", "delete"]),
          file: short,
          to: short.optional(),
        })
        .parse(input);
      const source = await resolveFile(root, a.file);
      if (!(await fs.lstat(source)).isFile())
        throw Error("Choose a regular file.");
      if (
        !(await approve(
          `${a.op === "delete" ? "Move to Recycle Bin" : "Rename file"}?`,
          `${source}${a.to ? `\n→ ${a.to}` : ""}`,
        ))
      )
        return false;
      if (a.op === "delete") await shell.trashItem(source);
      else {
        const dest = await resolveFile(root, short.parse(a.to), true);
        await fs.link(source, dest); // Fails if the destination already exists.
        try {
          await fs.unlink(source);
        } catch (e) {
          await fs.unlink(dest);
          throw e;
        }
      }
      return true;
    }
    case "read":
      return read(root, short.parse(input));
    case "write": {
      const a = z
        .object({ file: short, content: str, original: str.nullable() })
        .parse(input);
      const dest = await resolveFile(root, a.file, true);
      if (a.original === null)
        await fs.writeFile(dest, a.content, { flag: "wx" });
      else {
        if ((await read(root, a.file)) !== a.original)
          throw Error("File changed on disk. Reopen it before saving.");
        await fs.writeFile(dest, a.content);
      }
      return;
    }
    case "githubSkill": {
      const u = new URL(short.parse(input));
      if (
        u.protocol !== "https:" ||
        u.host !== "raw.githubusercontent.com" ||
        u.username ||
        u.password ||
        u.search ||
        u.hash ||
        !u.pathname.endsWith("/SKILL.md")
      )
        throw Error(
          "Enter a raw.githubusercontent.com URL ending in /SKILL.md.",
        );
      const response = await fetch(u, {
        redirect: "error",
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok || !response.body)
        throw Error(`GitHub returned HTTP ${response.status}`);
      let size = 0;
      const parts: Uint8Array[] = [];
      for await (const part of response.body as unknown as AsyncIterable<Uint8Array>) {
        size += part.length;
        if (size > 200000) throw Error("Skill exceeds size limit.");
        parts.push(part);
      }
      return Buffer.concat(parts).toString("utf8");
    }
    case "note": {
      const a = z
        .object({
          id: z.string().uuid(),
          kind: z.enum([
            "Skills",
            "Knowledge Base",
            "Prompt Library",
            "Projects",
            "MCP Servers",
            "Model Arena",
            "Model Group",
          ]),
          title: short,
          body: str,
        })
        .parse(input);
      if (
        a.kind === "Skills" &&
        !/^---\r?\n[\s\S]*?^name:\s*\S[\s\S]*?^description:\s*\S[\s\S]*?^---\s*$/m.test(
          a.body,
        )
      )
        throw Error("SKILL.md needs name and description in its front matter.");
      store.db
        .prepare("INSERT OR REPLACE INTO notes VALUES(?,?,?,?)")
        .run(a.id, a.kind, a.title, a.body);
      return;
    }
    case "removeNote":
      store.db.prepare("DELETE FROM notes WHERE id=?").run(short.parse(input));
      return;
    case "importText": {
      const d = await dialog.showOpenDialog(win, {
        properties: ["openFile"],
        filters: [{ name: "Documents & source", extensions }],
      });
      if (d.canceled) return null;
      return documentText(d.filePaths[0]);
    }
    case "backup": {
      const d = await dialog.showSaveDialog(win, {
        defaultPath: "dex-backup.sqlite",
      });
      if (d.filePath) store.db.prepare("VACUUM INTO ?").run(d.filePath);
      return;
    }
    case "ollama": {
      const { op, name, job } = z
        .object({
          op: z.enum(["list", "pull", "remove", "show"]),
          name: str.default(""),
          job: str.default("ollama"),
        })
        .parse(input);
      const url = new URL(endpoint(store.profile("Ollama").url));
      if (op === "pull" || op === "remove")
        if (
          !(await approve(
            `${op === "pull" ? "Download (may be several GB)" : "Remove"} Ollama model?`,
            `${name} at ${url.origin}`,
          ))
        )
          return;
      const r = await fetch(
        `${url.origin}/api/${{ list: "tags", pull: "pull", remove: "delete", show: "show" }[op]}`,
        {
          method: op === "list" ? "GET" : op === "remove" ? "DELETE" : "POST",
          body: op === "list" ? undefined : JSON.stringify({ model: name }),
          redirect: "error",
          signal: AbortSignal.timeout(op === "pull" ? 3600000 : 20000),
        },
      );
      if (!r.ok) throw Error(`Ollama HTTP ${r.status}`);
      if (op === "pull" && r.body) {
        const decoder = new TextDecoder();
        let pending = "",
          complete = false;
        const progress = (line: string) => {
          if (!line.trim()) return;
          const event = JSON.parse(line);
          if (event.error) throw Error(String(event.error));
          complete = event.status === "success";
          emit(
            job,
            `${event.status}${event.total ? ` · ${Math.round((100 * (event.completed || 0)) / event.total)}%` : ""}\n`,
          );
        };
        for await (const chunk of r.body as unknown as AsyncIterable<Uint8Array>) {
          const lines = (
            pending + decoder.decode(chunk, { stream: true })
          ).split("\n");
          pending = lines.pop() || "";
          for (const line of lines) progress(line);
        }
        progress(pending + decoder.decode());
        if (!complete)
          throw Error(
            "Ollama closed the download stream without confirming success.",
          );
        return;
      }
      return r.text();
    }
    case "mcpSessions":
      return [...clients.keys()];
    case "mcpConnect": {
      const url = short.parse(input);
      const config = mcpConfig(url);
      if (
        !(await approve(
          typeof config === "string" || "url" in config
            ? "Connect to MCP server?"
            : "Run this MCP server as your Windows user?",
          url,
        ))
      )
        return;
      const client = new Client({
        name: "dex-ai-studio",
        version: app.getVersion(),
      });
      try {
        await client.connect(transport(url, root), { timeout: 30000 });
        const capabilities = client.getServerCapabilities();
        const tools = capabilities?.tools
          ? (await client.listTools()).tools
          : [];
        const resources = capabilities?.resources
          ? (await client.listResources()).resources
          : [];
        const prompts = capabilities?.prompts
          ? (await client.listPrompts()).prompts
          : [];
        await clients.get(url)?.close();
        clients.set(url, client);
        client.onclose = () => {
          if (clients.get(url) === client) {
            clients.delete(url);
            emit("mcp:sessions", JSON.stringify([...clients.keys()]));
          }
        };
        return { tools, resources, prompts };
      } catch (e) {
        await client.close();
        throw e;
      }
    }
    case "mcpClose": {
      const url = short.parse(input);
      await clients.get(url)?.close();
      clients.delete(url);
      return;
    }
    case "mcpCall": {
      const a = z
          .object({
            url: short,
            name: short,
            args: z.record(z.string(), z.unknown()),
          })
          .parse(input),
        c = clients.get(a.url);
      if (!c) throw Error("Connect first.");
      if (
        await approve(
          `Execute MCP tool: ${a.name}?`,
          `${a.url}\n${JSON.stringify(a.args)}`,
        )
      )
        return c.callTool({ name: a.name, arguments: a.args });
      return;
    }
    case "terminal": {
      if (!root) throw Error("Select a workspace first.");
      const shell = z
        .enum(["powershell.exe", "cmd.exe", "Git Bash"])
        .parse(input);
      const program =
        shell === "Git Bash"
          ? path.join(
              process.env.ProgramFiles || "C:\\Program Files",
              "Git",
              "bin",
              "bash.exe",
            )
          : shell;
      if (shell === "Git Bash") await fs.access(program);
      if (
        !(await approve(
          "Open an interactive terminal?",
          `Commands run as your Windows user, starting in ${root}.`,
        ))
      )
        return;
      const id = randomUUID(),
        { spawn } = await import("node-pty");
      const p = spawn(
        program,
        shell === "powershell.exe" ? ["-NoLogo", "-NoProfile"] : [],
        {
          cwd: root,
          cols: 80,
          rows: 24,
          env: {
            SystemRoot: process.env.SystemRoot,
            PATH: process.env.PATH,
            TEMP: process.env.TEMP,
            USERPROFILE: process.env.USERPROFILE,
            COMSPEC: process.env.COMSPEC,
          },
        },
      );
      terminals.set(id, p);
      p.onData((s) => emit(id, s));
      p.onExit(() => {
        terminals.delete(id);
        emit(id, "\r\n[process exited]\r\n");
      });
      return id;
    }
    case "termInput": {
      const a = z.object({ id: short, data: str }).parse(input);
      terminals.get(a.id)?.write(a.data);
      return;
    }
    case "termSize": {
      const a = z
        .object({
          id: short,
          cols: z.number().int().min(1).max(1000),
          rows: z.number().int().min(1).max(500),
        })
        .parse(input);
      terminals.get(a.id)?.resize(a.cols, a.rows);
      return;
    }
    case "termClose":
      terminals.get(short.parse(input))?.kill();
      return;
    case "git": {
      const op = z
        .enum(["status", "history", "diff", "repos", "issues", "pulls", "auth"])
        .parse(input);
      const args = {
        status: ["status", "--short", "--branch"],
        history: ["log", "-30", "--oneline"],
        diff: ["diff", "--no-ext-diff"],
        repos: ["repo", "list", "--limit", "50"],
        issues: ["issue", "list"],
        pulls: ["pr", "list"],
        auth: ["auth", "status"],
      }[op];
      const local = ["status", "history", "diff"].includes(op);
      if (!root && local) throw Error("Choose a repository workspace first.");
      return (
        await run(local ? "git.exe" : "gh.exe", args, {
          cwd: root || app.getPath("userData"),
          timeout: 20000,
          windowsHide: true,
        })
      ).stdout;
    }
    case "repository": {
      if (!root) throw Error("Select a workspace first.");
      const a = z
        .object({
          op: z.enum(["clone", "browse", "branch", "switch", "pr"]),
          target: short,
          title: short.optional(),
          body: str.optional(),
        })
        .parse(input);
      const repo = /^[\w.-]+\/[\w.-]+$/,
        branch = /^[a-zA-Z0-9][a-zA-Z0-9_/-]*$/;
      if (
        ["clone", "browse"].includes(a.op)
          ? !repo.test(a.target) || a.target.includes("..")
          : !branch.test(a.target)
      )
        throw Error("Invalid repository or branch name.");
      let executable = "gh.exe",
        args: string[];
      switch (a.op) {
        case "browse":
          args = [
            "api",
            `repos/${a.target}/contents`,
            "--jq",
            ".[] | [.type,.path] | @tsv",
          ];
          break;
        case "clone":
          args = ["repo", "clone", a.target];
          break;
        case "branch":
          executable = "git.exe";
          args = ["branch", a.target];
          break;
        case "switch":
          executable = "git.exe";
          args = ["switch", a.target];
          break;
        default:
          args = [
            "pr",
            "create",
            "--base",
            a.target,
            "--title",
            a.title || "",
            "--body",
            a.body || "",
          ];
      }
      if (
        a.op !== "browse" &&
        !(await approve(
          `Authorize ${a.op}?`,
          `${root}\n${executable} ${args.join(" ")}`,
        ))
      )
        return "Cancelled";
      const result = await run(executable, args, {
        cwd: root,
        timeout: 60000,
        windowsHide: true,
      });
      return result.stdout || result.stderr || "Command completed.";
    }
    default:
      throw Error("Unknown operation.");
  }
}
function startUpdates() {
  const folder = path.dirname(process.execPath);
  const helper = path.join(folder, "DEX-AI-Studio-Updater.exe");
  const portable = process.env.PORTABLE_EXECUTABLE_FILE;
  const edition: Edition | null =
    !app.isPackaged || process.platform !== "win32"
      ? null
      : portable
        ? "Portable"
        : existsSync(path.join(folder, "Uninstall DEX AI Studio.exe"))
          ? "Setup"
          : null;
  const cache = path.join(app.getPath("temp"), "dex-ai-studio-updates");
  updates = new Updates({
    installed: app.getVersion(),
    edition,
    temp: cache,
    changed: (state) => emit("app:update", JSON.stringify(state)),
    readRelease: async () =>
      JSON.parse(
        (
          await run(helper, ["--check"], {
            timeout: 6000,
            windowsHide: true,
            maxBuffer: 2 * 1024 * 1024,
          })
        ).stdout,
      ),
    canRestart: () => {
      if (jobs.size || terminals.size)
        throw Error(
          "Stop running model requests and close terminals before updating.",
        );
    },
    install: async (dir, file, digest) => {
      const copy = path.join(dir, path.basename(helper));
      await fs.copyFile(helper, copy);
      const child = spawn(
        copy,
        [
          "--apply",
          edition!,
          String(process.pid),
          file,
          portable || process.execPath,
          digest,
        ],
        { cwd: dir, detached: true, stdio: "ignore", windowsHide: true },
      );
      await new Promise<void>((resolve, reject) => {
        child.once("error", reject);
        child.once("spawn", resolve);
      });
      child.unref();
      app.quit();
    },
  });
  if (!edition) return;
  void (async () => {
    await fs.mkdir(cache, { recursive: true });
    for (const entry of await fs.readdir(cache, { withFileTypes: true })) {
      if (
        !entry.isDirectory() ||
        !/^dex-update-[a-zA-Z0-9]{6}$/.test(entry.name)
      )
        continue;
      const dir = path.join(cache, entry.name);
      if ((await fs.lstat(dir)).mtimeMs < Date.now() - 86400000)
        await fs.rm(dir, { recursive: true, force: true });
    }
  })().catch(() => {});
  void updates.check();
  updateTimer = setInterval(() => void updates.check(), 30 * 60_000);
  updateTimer.unref();
}
if (!app.requestSingleInstanceLock()) app.quit();
else
  app.whenReady().then(async () => {
    session.defaultSession.setPermissionRequestHandler(
      (contents, permission, cb, details) => {
        if (
          permission === "media" &&
          contents === win?.webContents &&
          isStudioPage(contents.getURL()) &&
          "mediaTypes" in details &&
          details.mediaTypes?.length === 1 &&
          details.mediaTypes[0] === "audio"
        ) {
          void approve(
            "Record microphone audio?",
            "The clip remains in the composer until you request transcription.",
          ).then(cb, () => cb(false));
        } else cb(false);
      },
    );
    win = new BrowserWindow({
      width: 1350,
      height: 880,
      minWidth: 800,
      minHeight: 600,
      backgroundColor: "#111118",
      autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, "preload.cjs"),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    startUpdates();
    store = openStore(path.join(app.getPath("userData"), "studio.sqlite"));
    if (!store.setting("workspace")) {
      const starter = path.join(
        app.getPath("userData"),
        "Workspaces",
        "Starter",
      );
      await fs.mkdir(starter, { recursive: true });
      store.set("workspace", await fs.realpath(starter));
    }
    ipcMain.handle("dex:call", (e, action, input) => {
      if (
        e.sender !== win.webContents ||
        e.senderFrame !== win.webContents.mainFrame ||
        !isStudioPage(e.senderFrame.url)
      )
        throw Error("Invalid sender.");
      return handle(action, input);
    });
    await win.loadFile(ui);
  });
app.on("second-instance", (_e, argv) => {
  if (!win || win.isDestroyed()) return;
  if (win.isMinimized()) win.restore();
  win.focus();
  if (argv.includes("--check-for-update")) void updates.check();
});
app.on("window-all-closed", () => app.quit());
app.on("before-quit", () => {
  if (updateTimer) clearInterval(updateTimer);
  updates?.close();
  for (const p of terminals.values()) p.kill();
  for (const c of jobs.values()) c.abort();
});

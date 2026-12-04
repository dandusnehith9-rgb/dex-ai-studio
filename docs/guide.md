# Using DEX AI STUDIOS

A Windows desktop workspace for local and cloud AI. Chat with a selected model, compare responses, edit a project in Monaco, run an interactive Windows terminal, or give an agent permission to use workspace and MCP tools. The application launches offline without an account or API key.

## Install

Run `DEX-AI-Studio-Setup.exe` for the installer, or run `DEX-AI-Studio-Portable.exe` without installation. These unsigned Windows x64 artifacts are generated in `release/`. Compare `Get-FileHash .\release\DEX-AI-Studio-Setup.exe -Algorithm SHA256` with `release/SHA256SUMS.txt`. Windows may show SmartScreen for unsigned executables. The portable launcher still uses a persistent app-data profile by default.

## Windows updates

The installer includes `DEX AI Studio.exe` and `DEX-AI-Studio-Updater.exe`. Launch DEX as usual: the rotating mark appears while the companion checks the latest stable release of the [Windows updates repository](https://github.com/dandusnehith9-rgb/dex-ai-studio-updates). Offline or rate-limited checks do not prevent startup. DEX checks again every 30 minutes while running, or when you select **Settings → Check for updates**.

If a newer build is available, save your work, finish model requests, close active terminals and click **Install update**. You can cancel during download. DEX verifies the byte count and SHA256 digest, closes, installs and reopens using your existing profile. A portable update replaces the executable at its original location; keep it in a writable folder. The helper checks the digest again before replacing or launching anything. Version 1.0.x needs one manual upgrade to get the updater.

You can also run the companion executable directly from the installation directory. The separately downloadable companion can locate an installed DEX or a sibling `DEX-AI-Studio-Portable.exe`; it is not a substitute for the main application.

## First conversation

1. Open **AI Models**, choose a provider, review the endpoint and enter its key if required. Keys are encrypted for your Windows user. Local runtimes don't normally require one.
2. Choose **Discover models**, select an ID, then **Save configuration**. If discovery is unavailable, enter a model ID supplied by the provider. Use **Inspect capabilities & pricing** to inspect metadata when advertised.
3. Open **New Chat**, check the displayed provider and model, and send a message. Generation streams into the conversation; **Stop** cancels it. Search reopens saved chats, including archived ones.
4. Use the paperclip for a document or source file. Importable formats include TXT, Markdown, JSON, CSV, PDF text layers, DOCX, PPTX and XLSX. Scanned PDFs require external OCR. Image attachments require advertised vision support.

Alternatively, choose **Guided setup** on Home to select a runtime, configure a provider and choose a default model and workspace in sequence. **Voice tools** discovers compatible OpenAI transcription and speech models. Record locally, then explicitly transcribe into the composer or synthesize the latest reply. Research mode can attach bibliographic results from Crossref with DOI citations.

### Local AI

Start your inference server separately. Defaults are Ollama `http://127.0.0.1:11434/v1`, LM Studio `http://127.0.0.1:1234/v1`, llama.cpp `http://127.0.0.1:8080/v1` and vLLM `http://127.0.0.1:8000/v1`. **Detect local server** uses the LM Studio CLI or loopback Ollama host setting when available, then verifies discovery. Ollama's model center can inspect, download and remove models after explicit authorization. Model weights are not included. Speed and capacity depend on RAM, GPU and quantization.

### Cloud AI

Native adapters cover OpenAI, Anthropic and Gemini. Compatible presets include OpenRouter, NVIDIA NIM, DeepSeek, Z.ai, Mistral, Groq, Cerebras, Together, Fireworks and xAI. Custom OpenAI- and Anthropic-compatible endpoints support manual registration. A compatible protocol does not guarantee access to a particular model, tool calling, speech, images or pricing information.

## Workspaces

- **Model Arena:** compare two to six models concurrently. Save comparisons with a preferred answer. **Settings → Model routing rules** assigns preferred models by task. Preview the route before sending; private routes require loopback.
- **Projects:** associate a folder, instructions, model and library entries. Open a project chat to attach the selected context. **Knowledge Base** supports full-text retrieval and optional semantic search with an installed embedding model on a loopback endpoint. Vectors are cached locally and retrieved passages include source titles.
- **Coding Workspace:** browse and search paths, create/edit files, compare edits, rename or recycle files. Terminals use ConPTY through node-pty and xterm. Choose a trusted workspace first.
- **Agents:** choose a tool-capable model. Agent tools can inspect files, propose exact edits, create new files, run project checks, inspect MCP tools and request tool execution. Review each native approval dialog. A denial or failed check is not success.
- **MCP Servers:** connect with stdio or Streamable HTTP, inspect schemas, resources and prompts, then call a tool with explicit authorization. See [MCP setup and engine bridges](mcp.md).
- **Skills and prompts:** import, edit and reuse Markdown instructions. Select a built-in skill recipe or review a raw GitHub `SKILL.md`. Attach chosen skills to a project rather than granting them new permissions.
- **GitHub:** local Git supports status, history, diffs and branches. Install `gh`, authenticate locally with `gh auth login`, and restart the app to use repository, issue and PR operations.

## Development and packaging

Use Windows x64 with Node.js 24+ and npm. Install locked versions:

```powershell
npm.cmd ci
npm.cmd run lint
npm.cmd test
npm.cmd start
```

Build, package and exercise the executable:

```powershell
npm.cmd run package
npm.cmd run smoke
node scripts/portable-test.mjs
powershell -ExecutionPolicy Bypass -File scripts/installer-test.ps1
```

`npm run package` writes the installer, portable app, updater, reporter, vault, complete Windows ZIP, SHA256 manifest and build information to `release/`. It also copies the executables and ZIP to `MAIN-Build/`. For an exact copy of a published build, use the [Windows update channel](https://github.com/dandusnehith9-rgb/dex-ai-studio-updates/releases/latest). The smoke suite uses an isolated profile, a loopback test provider and temporary files. `scripts/live-local.mjs` additionally tests a real installed **llama-server.exe** and GGUF supplied as arguments. See [architecture and database recovery](architecture.md), [build status](../BUILD_STATUS.md), and [roadmap](../ROADMAP.md).

## Troubleshooting

| Symptom | Check |
|---|---|
| Connection refused | Start the external runtime and verify the configured port. |
| 401 / 403 | Check the key and account's model entitlement. Re-enter the key after changing the endpoint. |
| Model discovery unavailable | Use a documented manual ID; discovery and inference are separate requests. |
| Agent cannot use tools | Select a tool-capable model, choose a workspace, and review the native permission dialog. |
| MCP has no tools | Inspect advertised capabilities. Check server command, arguments, dependencies and engine bridge. |
| `git` or `gh` not found | Install the CLI, add it to PATH and restart DEX. |

See [security](../SECURITY.md), [contributing](../CONTRIBUTING.md), the [MIT license](../LICENSE), and [third-party notices](../THIRD_PARTY.md).

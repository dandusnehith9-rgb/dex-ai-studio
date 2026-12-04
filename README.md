# DEX AI STUDIOS

[Explore the 35 features in the Studio update](docs/studio-features.md).

A Windows desktop client for working with local and cloud models in the same project. Compare answers side by side, give a model selected files as context, or approve a coding agent’s changes before they reach disk.

**[Download for Windows x64](https://github.com/dandusnehith9-rgb/dex-ai-studio-updates/releases/latest/download/DEX-AI-Studio-Setup.exe)** · [Portable executable](https://github.com/dandusnehith9-rgb/dex-ai-studio-updates/releases/latest/download/DEX-AI-Studio-Portable.exe) · [Release notes and checksums](https://github.com/dandusnehith9-rgb/dex-ai-studio-updates/releases)

![DEX AI Studio Home with the centered session composer, mode selector, file attachment and workspace picker](docs/home.png)

## Start a session

**Long runs (1.4.0):** Agent and Coding show each step and can work for 40 steps or 15 minutes per turn. If interrupted, reopen the conversation and choose **Continue work**. Tool receipts provide a checkpoint for the next turn. For workspace listing, reading and new-file creation, **Always allow here** saves the permission for this folder, endpoint and model. Two exact inspection commands (`Get-Location` and `Get-ChildItem -Name`) can also be remembered. Use Settings to review and revoke grants.

**Windows companions:** [Get the complete ZIP](https://github.com/dandusnehith9-rgb/dex-ai-studio-updates/releases/latest/download/DEX-AI-Studio-Windows.zip). Reporter opens a draft in your email app; you review and send it. Vault uses Windows current-user encryption for a local notebook; the model does not receive the contents. This is private storage, not a Docker runtime or an isolated command environment.

New conversations start in **Agent**. DEX creates a `Workspaces/Starter` folder inside its local user-data directory if no workspace has been chosen. The folder shown under the composer is where files are written. Choose a different workspace to work on an existing project. A tool-capable model can create nested text files and request PowerShell; each action still requires your approval. Commands start in that folder and run with your Windows permissions, not inside an OS sandbox. Select **Chat** for text-only conversations.

From **Home**, select a configured model, choose **Agent**, and pick a workspace. Try “Check my working tree and summarize what changed.” A tool-capable model can propose a PowerShell command; DEX shows its exact text and working directory before you approve. The model receives the exit code and output. For conversation without command tools, use **Chat**. Type `/` in the Home composer to open a workspace, model, history or settings shortcut.

1. Run the installer, or open the portable executable. Both are unsigned; checksums are included with each release.
2. Open **Guided setup**. Connect Ollama, LM Studio or another local server, or enter a cloud provider’s API key. No account is needed to launch the app.
3. Choose a model and open **New Chat**. Conversations are stored in SQLite on your machine. The provider shown in the composer receives the prompt and any context you attach.

**Updates:** Starting with 1.1.0, DEX checks the official GitHub release at startup and every 30 minutes while open. Choose **Install update** when the banner appears. DEX downloads the matching edition, checks its SHA256 digest, installs it and restarts. Your profile stays in place. You can also check from **Settings** or run `DEX-AI-Studio-Updater.exe` beside the installed app. Users of 1.0.x must download the new installer or portable executable once.

## Inside the workspace

| | |
|---|---|
| **Model Arena** | Send one prompt to several models and compare their streamed responses, latency and reported usage. |
| **Coding Workspace** | Edit files in Monaco, review diffs and run PowerShell, CMD or Git Bash. Agent file changes and project commands require approval. |
| **Project knowledge** | Attach instructions, skills and documents to a project. Retrieve cited passages with full-text search or a local embedding model. |
| **MCP servers** | Inspect and call tools over stdio or HTTP. Connect an installed bridge for Blender, Roblox Studio or Unity. |

[Provider setup and troubleshooting](docs/guide.md) · [MCP configuration](docs/mcp.md) · [Tested integrations](BUILD_STATUS.md)

## Build from source

On Windows x64 with Node.js 24+ and npm:

```powershell
npm ci
npm test
npm start
```

Run `npm run package` to produce the installer and portable executable in `release/`. See the [build guide](docs/guide.md#development-and-packaging) for packaged-app tests.

[Architecture](docs/architecture.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [MIT license](LICENSE)

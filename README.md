<h1 align="center"><img src="docs/brand/studio-cover.svg" width="100%" alt="DEX AI STUDIOS — Local models. Real files. Your terminal."></h1>

<p align="center">Give a model a project folder. Review the commands it wants to run.<br>Open the files it creates in the same Windows workspace.</p>

<p align="center">
  <a href="https://github.com/dandusnehith9-rgb/dex-ai-studio-updates/releases/latest/download/DEX-AI-Studio-Portable.exe"><img src="docs/brand/portable-download.svg" width="260" alt="Download the portable app for Windows x64"></a><br>
  <a href="https://github.com/dandusnehith9-rgb/dex-ai-studio-updates/releases/latest/download/DEX-AI-Studio-Setup.exe">Windows installer</a> &nbsp;·&nbsp;
  <a href="https://github.com/dandusnehith9-rgb/dex-ai-studio-updates/releases/latest">Release notes &amp; checksums</a>
</p>

<p align="center"><a href="#try-it-before-connecting-a-model">First run</a> &nbsp;/&nbsp; <a href="#give-the-agent-its-first-task">Try the agent</a> &nbsp;/&nbsp; <a href="docs/guide.md">User guide</a> &nbsp;/&nbsp; <a href="CONTRIBUTING.md">Contribute</a></p>

## Inside the studio

| **01 &nbsp; / &nbsp; Agent workspace** | **02 &nbsp; / &nbsp; Developer Bench** |
|:---|:---|
| [![Home with its session composer, model selector and workspace picker](docs/home.png)](docs/home.png) | [![Developer Bench formatting JSON into a readable result](docs/developer-bench.png)](docs/developer-bench.png) |
| Start a session with a local or cloud model. Choose the folder where the agent will work. | Format JSON, calculate a checksum, or inspect a URL entirely on your machine. |

## Try it before connecting a model

Open the portable executable, press **Ctrl+K**, and type **Developer Bench**. Select **Format JSON**, paste `{"project":"first-session","tasks":["connect a model","create hello.txt"],"ready":true}`, and click **Run locally**. You can copy the formatted result immediately. No account, API key, or model download is needed for the bench.

## Give the agent its first task

1. Open **AI Models**. Connect a running local server such as Ollama or LM Studio, or configure a cloud provider. Choose **Discover models**, select a tool-capable model, and **Save configuration**. Model weights are not bundled.
2. Return to **Home** and select **Agent**. Keep the **Starter** workspace to try it without touching an existing project.
3. Send: **“Create `demo/hello.txt` containing `Hello from DEX`, then use PowerShell to read it back.”**

DEX shows the proposed actions for approval. After approving them, open **Coding Workspace → demo → hello.txt** to inspect the actual file. The turn receipt shows the tools that ran and the command’s exit code. General PowerShell commands run with your Windows permissions; saved approvals for supported actions can be revoked in **Settings**.

## What you can do next

| If you want to… | Open | What to try |
|---|---|---|
| Compare models on your own task | **Model Arena** | Send one prompt to two models and compare answers, elapsed time, and reported token usage. |
| Work on an existing repository | **Coding Workspace** | Open a folder, inspect a diff in Monaco, and run a project check in the terminal. |
| Give a model project-specific context | **Projects** | Attach instructions, documents, or reusable skills. Review cited passages from the knowledge base. |
| Use tools outside the editor | **MCP Servers** | Connect a local stdio or remote HTTP server and inspect the tools it actually advertises. |

Conversation history stays in SQLite on your machine. The **selected provider** receives the prompt, attached context, and relevant tool results. Use a local runtime when those should stay on-device.

## Pick your Windows download

| Download | Best for |
|---|---|
| [Portable `.exe`](https://github.com/dandusnehith9-rgb/dex-ai-studio-updates/releases/latest/download/DEX-AI-Studio-Portable.exe) | Trying DEX without installation. Your profile persists between launches. |
| [Installer `.exe`](https://github.com/dandusnehith9-rgb/dex-ai-studio-updates/releases/latest/download/DEX-AI-Studio-Setup.exe) | A regular installation with desktop and Start menu shortcuts. |
| [Complete Windows ZIP](https://github.com/dandusnehith9-rgb/dex-ai-studio-updates/releases/latest/download/DEX-AI-Studio-Windows.zip) | The installer, portable app, updater, bug reporter, and Windows-encrypted private notebook together. |

The executables are unsigned. Compare your download with the [published SHA256 manifest](https://github.com/dandusnehith9-rgb/dex-ai-studio-updates/releases/latest/download/SHA256SUMS.txt). Installed and portable editions can [update in place](docs/guide.md#windows-updates).

## Find your way around the project

| For users | For contributors |
|---|---|
| [Installation, providers & troubleshooting](docs/guide.md) | [Architecture & data storage](docs/architecture.md) |
| [MCP configuration & engine bridges](docs/mcp.md) | [Build, package & smoke-test on Windows](docs/guide.md#development-and-packaging) |
| [Studio feature index](docs/studio-features.md) · [What's new](CHANGELOG.md) | [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Verification history](BUILD_STATUS.md) |

**Build from source:** on Windows x64 with Node.js 24+ and npm, run:

```powershell
npm.cmd ci
npm.cmd test
npm.cmd start
```

The React interface lives in [`src/`](src/), Electron and model integrations in [`desktop/`](desktop/), Windows companions in [`updater/`](updater/), and packaging and end-to-end checks in [`scripts/`](scripts/). This repository holds the source; the [Windows update channel](https://github.com/dandusnehith9-rgb/dex-ai-studio-updates) distributes the matching binaries.

[![Windows packaging and smoke tests](https://github.com/dandusnehith9-rgb/dex-ai-studio/actions/workflows/windows.yml/badge.svg)](https://github.com/dandusnehith9-rgb/dex-ai-studio/actions/workflows/windows.yml) · [MIT license](LICENSE)

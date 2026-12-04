# Changelog

## 1.4.0

Agent and Coding runs can take up to 40 steps and 15 minutes. Step progress, saved tool checkpoints, interruption notices and **Continue work** make longer tasks easier to follow and resume. **Always allow here** remembers supported approvals for a workspace, provider endpoint and model. Settings lets you review and revoke individual grants. Edits, general commands, scripts and MCP calls still require review.

Two Windows companions ship alongside the app: **Reporter** opens a user-reviewed email draft to `dsdexdev@gmail.com`; **Vault** saves a private notebook encrypted with Windows DPAPI. Both are available from Settings or as standalone executables. The Windows ZIP contains the installer, portable app, updater, reporter and vault.

## 1.3.1

New sessions start in Agent mode with real workspace tools. New profiles get a persistent Starter workspace, and existing workspace selections are preserved. The file tool creates missing parent folders and verifies writes. DEX remembers the mode used in each conversation and shows actual tool results, including PowerShell exit codes, in the turn receipt.

## 1.3.0

DEX AI STUDIOS adds a searchable command and session switcher, focus mode, chat rendering and transcript improvements, six interface preferences, a DEX DEV AI preset, authenticated HTTP MCP configuration, and twelve offline developer utilities. See `docs/studio-features.md` for all 35 additions. Existing Windows executable names, database paths and update-channel asset names are preserved.

## 1.2.0

- Start a conversation from the centered Home composer. Select a configured model and mode, attach a document, choose the workspace, or type `/` for workspace, model, history and settings shortcuts. Reopen recent sessions from the top bar.
- Tool-capable models can request a one-line Windows PowerShell command in Agent, Coding and Assistant modes. Review the command and working directory before each run. The model receives the exit code and bounded stdout/stderr. Commands run as the current Windows user, not in a sandbox.

## 1.1.1

Windows now checks the dedicated `dex-ai-studio-updates` repository for stable releases. Both the installer and portable edition use the new channel. The source repository still publishes matching releases so 1.1.0 clients can migrate through their existing update banner. Local packaging also places a standalone portable executable in `MAIN-Build/`.

## 1.1.0

- Windows now checks for stable GitHub releases at launch, with a rotating DEX mark. An offline check times out and opens the workspace.
- A newer version unlocks the **Install update** banner. Downloads show progress, support cancellation, and are verified against GitHub's SHA256 digest before installation.
- The separate Windows updater installs the new version and restarts DEX. Portable updates replace the original portable executable in place. **Settings → Check for updates** runs a check on demand.
- Install or download this version once to enable updates; 1.0.x does not contain an updater.

## 1.0.1

Fixed Windows portable startup when the temporary directory uses an 8.3 short-path alias. DEX now recognizes the same installed page under either spelling while continuing to restrict IPC to its own main frame.

## 1.0.0

- Electron/React desktop workspace with local SQLite persistence and OS-protected provider credentials.
- Native and compatible AI adapters, streamed conversations, user-selected routing, model comparison and Ollama management.
- Approval-gated agent actions, Monaco editing and diff review, interactive Windows terminals and MCP tool calls.
- Project context, importable skills, document extraction, full-text retrieval and GitHub CLI operations.
- Automated Windows build, installer and portable smoke scripts, checksums and tag-triggered release workflow.

Windows x64 downloads include an installer, a portable executable, SHA256 checksums and build information. See `BUILD_STATUS.md` for verification and outstanding work.

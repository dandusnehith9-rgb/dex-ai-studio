# Architecture

**Renderer.** Vite builds React as static files. Monaco and xterm load with the workspace panel. The sandboxed renderer has no Node integration or direct network access. `src/shared.ts` defines shared profile and message types.

**Main process.** The preload exposes requests and streamed events. `desktop/index.ts` checks the originating frame and validates each operation. User-chosen files, server descriptions and tool results are untrusted data.

**Providers.** `desktop/providers.ts` selects native Anthropic, Google, OpenAI, or OpenAI-compatible adapters. Add a provider to `defaults`, implement its authentication and protocol mapping, then test discovery and inference separately. Missing capabilities and prices are unknown, not zero. Requests have cancellation and time limits.

**Agents.** The loop is bounded to eight steps and three minutes. Tools request native consent before reading, writing, executing project scripts or using MCP. Edits require an unambiguous original text match. New files use exclusive creation. Project checks run as the Windows user; authorization is not OS isolation. Interactive terminals are separate from agent tool calls.

**Database.** `desktop/store.ts` uses SQLite, foreign keys, WAL and transactional schema migrations. Drizzle maps reusable notes; prepared statements store profiles, projects, chats, messages, settings and tool executions. FTS5 indexes knowledge entries. Skills, prompts, server bookmarks and arena results use typed library entries. Back up from Settings. To recover, close the app, preserve its entire existing data folder, then place the backup in a fresh profile as `studio.sqlite`. Do not mix old WAL files with a restored database. Encrypted keys require the original Windows user environment.

**Skills.** `SKILL.md` begins with a `---` block containing `name:` and `description:`, followed by Markdown instructions. Import a file or public raw GitHub URL, review it and save. Attach entries to a project or use them as chat context. Skills cannot change consent rules.

**Packaging.** TypeScript validates the process boundary, esbuild bundles main/preload, and electron-builder creates NSIS and portable launchers. `scripts/notices.mjs` collects licenses; `scripts/artifacts.mjs` records checksums and build metadata. Release CI runs for explicitly pushed version tags.

**Windows updates.** `updater/Program.cs` builds an independent Windows executable with the .NET Framework compiler. At startup the main process invokes `--check` with a timeout. `desktop/updates.ts` validates the stable tag, exact repository and edition-specific asset URL, size and SHA256 digest. Renderer IPC allows checking, installing the verified offer or cancelling a download; it cannot supply URLs or executables. After download, a staged copy of the helper waits for the original process to exit, verifies the bytes again, and runs the NSIS installer or replaces the portable wrapper. New stable releases keep the same asset names. GitHub HTTPS and release metadata are the trust source; the binaries are not Authenticode-signed.

**Live upgrade verification.** `scripts/live-update-test.mjs` requires a disposable updater-enabled build with a version below the latest public release. Put its executable under `%TEMP%\dex-upgrade-*` and pass its absolute path followed by `Setup` or `Portable`. For `Setup`, use an isolated Windows account or machine with no existing installation. The script clicks the actual update banner, checks the restarted executable's version and verifies that a SQLite entry survives. This test really downloads and installs a release.

**Release channel.** `updater/channel.json` pins the distribution repository for both the native helper and the main process. The source repository produces a tested stable release. The `dex-ai-studio-updates` workflow copies the exact files, verifies their digests and publishes the same version. Its own workflow token writes only to the distribution repository. Clients compare stable release versions, not Git commit dates. Version 1.1.0 reads the source repository; once upgraded, both editions use the distribution repository.

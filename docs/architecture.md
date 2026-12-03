# Architecture

**Renderer.** Vite builds React as static files. Monaco and xterm load with the workspace panel. The sandboxed renderer has no Node integration or direct network access. `src/shared.ts` defines shared profile and message types.

**Main process.** The preload exposes requests and streamed events. `desktop/index.ts` checks the originating frame and validates each operation. User-chosen files, server descriptions and tool results are untrusted data.

**Providers.** `desktop/providers.ts` selects native Anthropic, Google, OpenAI, or OpenAI-compatible adapters. Add a provider to `defaults`, implement its authentication and protocol mapping, then test discovery and inference separately. Missing capabilities and prices are unknown, not zero. Requests have cancellation and time limits.

**Agents.** The loop is bounded to eight steps and three minutes. Tools request native consent before reading, writing, executing project scripts or using MCP. Edits require an unambiguous original text match. New files use exclusive creation. Project checks run as the Windows user; authorization is not OS isolation. Interactive terminals are separate from agent tool calls.

**Database.** `desktop/store.ts` uses SQLite, foreign keys, WAL and transactional schema migrations. Drizzle maps reusable notes; prepared statements store profiles, projects, chats, messages, settings and tool executions. FTS5 indexes knowledge entries. Skills, prompts, server bookmarks and arena results use typed library entries. Back up from Settings. To recover, close the app, preserve its entire existing data folder, then place the backup in a fresh profile as `studio.sqlite`. Do not mix old WAL files with a restored database. Encrypted keys require the original Windows user environment.

**Skills.** `SKILL.md` begins with a `---` block containing `name:` and `description:`, followed by Markdown instructions. Import a file or public raw GitHub URL, review it and save. Attach entries to a project or use them as chat context. Skills cannot change consent rules.

**Packaging.** TypeScript validates the process boundary, esbuild bundles main/preload, and electron-builder creates NSIS and portable launchers. `scripts/notices.mjs` collects licenses; `scripts/artifacts.mjs` records checksums and build metadata. Release CI runs for explicitly pushed version tags.

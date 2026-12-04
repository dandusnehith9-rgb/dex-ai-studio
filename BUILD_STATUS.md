# Build status

## Published Windows builds

Use the [latest stable release](https://github.com/dandusnehith9-rgb/dex-ai-studio-updates/releases/latest) for current binaries, build information and checksums. The [Windows packaging workflow](https://github.com/dandusnehith9-rgb/dex-ai-studio/actions/workflows/windows.yml) exercises the packaged app before release. The sections below are historical verification records; their hashes apply only to the builds named there.

## Windows updater (1.1.0)

The companion updater builds as a separate executable. Local lint and TypeScript validation passed; Vitest passed 23/23 tests. Live upgrade checks used two disposable, updater-enabled fixtures labeled 1.0.0, one installed and one portable. Both discovered public v1.0.1, downloaded from GitHub on clicking the banner, verified the executable, restarted into v1.0.1 and preserved a SQLite entry. These fixtures are not the historical 1.0.x releases, which do not have an updater. See the linked hosted runs and release manifests for current artifact status.

## Verified milestones

- Initialized local Git on `main`; TypeScript desktop app builds from the lockfile.
- Unit and integration tests exercised protocol authentication headers, persistence across reopen, workspace restrictions, private routing, Office text extraction and a real stdio MCP handshake/tool call.
- Playwright exercised Electron startup, model discovery, streamed chat, persisted history, Monaco file creation and a real CMD terminal in an isolated profile.
- Live local inference succeeded through the packaged application with a real llama.cpp Windows CPU runtime and a small external GGUF. OpenRouter public model discovery was reachable. Neither test used a cloud inference key.

## Delivery gates

- Local Windows artifacts: `release/DEX-AI-Studio-Setup.exe` and `release/DEX-AI-Studio-Portable.exe`. Exact sizes and checksums are listed below.
- [Repository](https://github.com/dandusnehith9-rgb/dex-ai-studio) · [Hosted build runs](https://github.com/dandusnehith9-rgb/dex-ai-studio/actions) · [Published releases](https://github.com/dandusnehith9-rgb/dex-ai-studio/releases). Use the checksum manifest attached to the specific release you download; separate builds need not be byte-identical.
- Live Ollama discovery, native inventory/inspection and generation succeeded on an isolated loopback runtime. LM Studio's CLI identified its running server on a non-default port; DEX discovered models and persisted a real generated response. No user model was removed or replaced.
- Blender 5.3: the packaged DEX client connected to the BlenderMCP server, discovered 12 tools and read the factory scene including its Cube. Roblox's installed official StudioMCP server advertised 41 tools; no open place was available for a mutation test. Unity was not verified.
- Cloud generation and OpenAI speech need an account with model access. Public OpenRouter discovery, real Crossref citation search and local Git status were verified through DEX.
- See `ROADMAP.md` for remaining specification gaps. A successful core build does not close those items.

## Build verification

- Windows x64 build from application commit `17840d9`, Electron `42.11.18`, Node `26.13.1`. The source lockfile installed successfully with `npm ci`.
- TypeScript validation and ESLint passed. Vitest: **19/19 passed**. `npm audit`: **0 reported vulnerabilities** at verification time.
- The Playwright smoke test covers streamed chat, restart persistence, Monaco file creation, an actual PTY command, agent tool execution, independent arena requests, denial of file deletion, encrypted key storage and invalidation of credentials when changing endpoints.
- Final artifact runs: unpacked executable passed smoke; NSIS installed into a fresh directory, the installed executable passed the same smoke, and the uninstaller exited successfully. The portable wrapper launched and saved a skill in a fresh profile.
- Final live checks: llama.cpp, Ollama and LM Studio all generated persisted text and returned nonzero token usage. The LM Studio test also detected its non-default port and retrieved a cited passage with its local embedding model.
- Gitleaks scanned staged source and local commit history. No secrets were reported. The reviewed screenshot shows only the empty first-run profile.
- Both Windows artifacts are unsigned. Their SHA256 checksums were recomputed independently of the build script:

| File | Bytes | SHA256 |
|---|---:|---|
| `DEX-AI-Studio-Setup.exe` | 136367000 | `ba5a4ad4bab1982057f2a09550b09fd883e88b98758ea3848dbf739f53fc5e93` |
| `DEX-AI-Studio-Portable.exe` | 117286536 | `bee234e772d04cfc9f2b2a704f1394af928e36f524936eb01aef476caa64e802` |

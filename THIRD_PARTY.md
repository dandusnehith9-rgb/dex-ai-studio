# Third-party software

DEX AI Studio's own code is MIT licensed. Bundled components retain their licenses, including Electron (MIT, with Chromium notices), React (MIT), TypeScript and Playwright (Apache-2.0), Monaco (MIT), Lucide (ISC), Tailwind CSS (MIT), Motion (MIT), xterm.js and node-pty (MIT), MCP TypeScript SDK (MIT), and SQLite (public domain). KaTeX ships its own font licenses. See the precise versions in `package-lock.json`.

`scripts/notices.mjs` copies installed package license and notice texts into `dist/THIRD-PARTY-NOTICES.txt` during the build. Electron's license and Chromium notices are distributed by the packager. No model weights, proprietary game engines, or third-party service credentials are redistributed.

The shared button follows the [shadcn/ui](https://github.com/shadcn-ui/ui) component pattern (MIT, copyright shadcn); see the MIT terms in `LICENSE`. The DEX geometric app icon is original and can be regenerated with `scripts/icon.ps1`.

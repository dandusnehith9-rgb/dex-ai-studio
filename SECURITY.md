# Security

Report vulnerabilities privately through the repository's Security Advisories channel when available. If private reporting is unavailable, request private contact in an issue without disclosing sensitive details. Include the affected version, platform, impact, and minimal reproduction. Do not attach real credentials, conversation databases or customer workspaces.

Provider requests originate in the Electron main process. Saved API keys use Electron safeStorage (Windows DPAPI). Conversation text, documents, prompts, MCP bookmarks and terminal output do not have application-level encryption. Do not paste secrets into bookmarks. Changing a provider endpoint clears its saved key unless a replacement is explicitly supplied.

The editor restricts paths to a chosen local directory. Terminals, npm scripts and stdio MCP servers are ordinary processes running with the user's Windows permissions, **not sandboxed processes**. Review commands and tool arguments before approving. A tool's description and response can contain untrusted instructions. Close the app to terminate its active sessions.

Before publishing: stage only intended source, review `git diff --cached`, scan with a secret scanner, review screenshots and workflow changes, and check the artifact manifest. Production signing credentials belong in a private build environment.

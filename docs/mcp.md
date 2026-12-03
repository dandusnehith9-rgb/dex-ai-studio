# Connecting MCP servers

Enter a Streamable HTTP URL or a JSON object with `command`, `args` and optional `envFrom`. `envFrom` contains environment variable **names**, never values. A bookmark saves configuration, not a running connection. **Connect & inspect** requests permission, performs a handshake and lists the capabilities actually advertised. Enter a tool's exact name, supply JSON arguments matching the schema and approve the call.

| Integration | Configuration |
|---|---|
| Blender | Install and enable the matching BlenderMCP add-on in Blender. A tested server version is `{"command":"uvx","args":["--from","blender-mcp==2.0.0","blender-mcp"],"envFrom":["LOCALAPPDATA","APPDATA"]}`. For a non-default port, also pass `BLENDER_PORT` by name. DEX called `get_scene_info` on a fresh Blender 5.3 scene through this transport. |
| Roblox Studio | Enable Studio's MCP integration and copy the executable path and args from Studio's own configuration. A Windows `StudioMCP.exe` launched with `["--stdio"]` advertised 41 tools during verification. Open a place in Studio to use place-specific tools. |
| Unity | Install a compatible Unity MCP package, start its server and copy the displayed URL. For a server configured on port 8080 at `/mcp`, enter `http://127.0.0.1:8080/mcp`. |
| GitHub | For the official locally installed binary: `{"command":"github-mcp-server","args":["stdio"],"envFrom":["GITHUB_PERSONAL_ACCESS_TOKEN"]}`. Configure the credential outside DEX; the separate GitHub workspace uses `gh auth login`. |
| Filesystem | Install the official filesystem MCP package in a tools directory. Use `node` as `command`, with the installed server's absolute `dist/index.js` path and an explicitly allowed folder as its two args. |
| Browser | Install `@playwright/mcp` in a tools directory. Use `node` with the installed package's absolute `cli.js` path as its argument. |
| Database | For an installed Python `mcp-server-sqlite` distribution, supply its executable as `command`, and `["--db-path","D:\\Data\\research.sqlite"]` as `args`, replacing the example with your approved database. |

DEX supplies transport, tool discovery and consent; each engine needs its own compatible bridge. Local stdio processes have your Windows user permissions. Review executable paths and arguments. Do not paste credentials into command lines.

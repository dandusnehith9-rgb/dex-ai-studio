// Never remember an arbitrary shell command, project script or remote MCP call.
// Stored settings are bound to the full provider endpoint, model and workspace.
export function trustKey(
  root: string,
  provider: string,
  url: string,
  model: string,
  operation: string,
  command?: string,
) {
  if (!root) return;
  if (
    !["list files", "send file to model", "create file"].includes(operation)
  ) {
    if (
      operation !== "run PowerShell" ||
      !command ||
      !["Get-Location", "Get-ChildItem -Name"].includes(command)
    )
      return;
  }
  return (
    "workspace-trust:" +
    JSON.stringify([root, provider, url, model, operation, command || ""])
  );
}

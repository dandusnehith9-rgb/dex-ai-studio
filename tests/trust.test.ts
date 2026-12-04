import { expect, it } from "vitest";
import { trustKey } from "../desktop/trust";
it("separates grants by workspace, destination, model and action", () => {
  const key = trustKey("A", "p", "url", "m", "list files");
  expect(key).toBeTruthy();
  for (const other of [
    trustKey("B", "p", "url", "m", "list files"),
    trustKey("A", "p", "new", "m", "list files"),
    trustKey("A", "p", "url", "other", "list files"),
    trustKey("A", "p", "url", "m", "create file"),
  ])
    expect(other).not.toBe(key);
});
it("only remembers exact inspection commands, never scripts, edits or MCP calls", () => {
  const grant = (op: string, cmd?: string) =>
    trustKey("A", "p", "url", "m", op, cmd);
  expect(grant("run PowerShell", "Get-Location")).toBeTruthy();
  for (const [op, cmd] of [
    ["run PowerShell", "Get-Location; whoami"],
    ["run PowerShell", "npm test"],
    ["run project script", ""],
    ["edit file", ""],
    ["call MCP tool", ""],
  ])
    expect(grant(op, cmd)).toBeUndefined();
});

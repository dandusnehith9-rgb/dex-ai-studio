import { it, expect } from "vitest";
import { route } from "../src/router";
import { mcpConfig, transport } from "../desktop/mcp";
import { documentText } from "../desktop/documents";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { zipSync, strToU8 } from "fflate";
import { tmpdir } from "node:os";
import path from "node:path";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
it("fails closed when private routing is misconfigured", () => {
  const p = {
    provider: "Custom OpenAI" as const,
    model: "local",
    url: "https://example.org",
  };
  expect(() => route("confidential", "Automatic", { Private: p }, [p])).toThrow(
    "loopback",
  );
  expect(
    route("confidential", "Automatic", { Private: p }, [
      { ...p, url: "http://127.0.0.1:1234" },
    ]).category,
  ).toBe("Private");
  expect(() => route("debug a function", "Automatic", {}, [p])).toThrow(
    "Coding",
  );
});
it("uses a real MCP stdio handshake and tool call", async () => {
  const client = new Client({ name: "test-client", version: "1" });
  const cfg = JSON.stringify({
    command: process.execPath,
    args: [path.resolve("tests/mcp-fixture.mjs")],
  });
  try {
    await client.connect(transport(cfg, process.cwd()));
    expect((await client.listTools()).tools[0].name).toBe("echo");
    const r = await client.callTool({
      name: "echo",
      arguments: { text: "hello" },
    });
    expect(r.content).toEqual([{ type: "text", text: "hello" }]);
  } finally {
    await client.close();
  }
});
it("rejects inline stdio secrets in environment configuration", () =>
  expect(() =>
    mcpConfig('{"command":"node","env":{"TOKEN":"example"}}'),
  ).toThrow());
it.each([
  [
    "docx",
    "word/document.xml",
    "<w:document><w:p><w:t>Hello</w:t></w:p></w:document>",
  ],
  [
    "pptx",
    "ppt/slides/slide1.xml",
    "<p:sld><a:p><a:t>Hello</a:t></a:p></p:sld>",
  ],
  [
    "xlsx",
    "xl/worksheets/sheet1.xml",
    '<worksheet><row><c t="inlineStr"><is><t>Hello</t></is></c></row></worksheet>',
  ],
])("extracts %s office content", async (ext, entry, xml) => {
  const dir = await mkdtemp(path.join(tmpdir(), "dex-doc-"));
  const f = path.join(dir, `input.${ext}`);
  try {
    await writeFile(f, zipSync({ [entry]: strToU8(xml) }));
    expect((await documentText(f)).body.trim()).toBe("Hello");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

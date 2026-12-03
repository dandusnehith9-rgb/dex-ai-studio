import { it, expect } from "vitest";
import { route } from "../src/router";
import { mcpConfig, transport } from "../desktop/mcp";
import { documentText } from "../desktop/documents";
import { semanticSearch } from "../desktop/embeddings";
import { openStore } from "../desktop/store";
import { createServer } from "node:http";
import { once } from "node:events";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { zipSync, strToU8 } from "fflate";
import { tmpdir } from "node:os";
import path from "node:path";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
it("extracts a real PDF text layer", async () => {
  const contents = "BT /F1 12 Tf 10 50 Td (Readable PDF) Tj ET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${contents.length} >>\nstream\n${contents}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((o, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets
    .slice(1)
    .map((n) => `${String(n).padStart(10, "0")} 00000 n \n`)
    .join("")}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const dir = await mkdtemp(path.join(tmpdir(), "dex-pdf-"));
  try {
    const f = path.join(dir, "sample.pdf");
    await writeFile(f, pdf);
    expect((await documentText(f)).body).toContain("Readable PDF");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
it("indexes local embedding vectors, reuses cached passages and rejects cloud routes", async () => {
  const s = openStore(":memory:"),
    calls: number[] = [];
  const server = createServer(async (req, res) => {
    let input = "";
    for await (const buf of req) input += buf;
    const texts = JSON.parse(input).input as string[];
    calls.push(texts.length);
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({
        data: texts.map((v, i) => ({
          index: i,
          embedding: v.includes("apple") ? [1, 0] : [0, 1],
        })),
      }),
    );
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/v1`;
    const docs = ["apple fruit", "code editor"].map((body, i) => ({
      title: `Source ${i}`,
      id: String(i),
      body,
      kind: "Knowledge Base",
    }));
    await expect(
      semanticSearch(s.db, docs, "https://example.org", "embed", "apple"),
    ).rejects.toThrow("loopback");
    const first = await semanticSearch(s.db, docs, url, "embed", "apple");
    expect(first[0].title).toContain("Source 0");
    await semanticSearch(s.db, docs, url, "embed", "apple");
    expect(calls).toEqual([1, 2, 1]);
  } finally {
    s.db.close();
    server.close();
  }
});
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

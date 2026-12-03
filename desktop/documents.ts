import fs from "node:fs/promises";
import path from "node:path";
import { unzipSync, strFromU8 } from "fflate";
import { XMLParser } from "fast-xml-parser";

const textExtensions = [
  "txt",
  "md",
  "csv",
  "json",
  "ts",
  "tsx",
  "js",
  "jsx",
  "py",
  "cs",
  "lua",
  "luau",
  "css",
  "html",
  "yaml",
  "yml",
  "toml",
  "rs",
  "cpp",
];
export const extensions = [...textExtensions, "pdf", "docx", "xlsx", "pptx"];
const parser = new XMLParser({
  preserveOrder: true,
  ignoreAttributes: false,
  removeNSPrefix: true,
  parseTagValue: false,
  trimValues: false,
  processEntities: false,
});
type Element = Record<string, unknown>;
function extract(xml: string, shared: string[] = []) {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml))
    throw Error("XML declarations with external entities are unsupported.");
  function walk(nodes: Element[]): string {
    return nodes
      .map((n) => {
        if ("#text" in n)
          return String(n["#text"]).replace(
            /&(lt|gt|amp|quot|apos);/g,
            (_s, k: string) =>
              ({ lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" })[k] ?? "",
          );
        const tag = Object.keys(n).find((k) => Array.isArray(n[k]));
        if (!tag) return "";
        const content = walk(n[tag] as Element[]);
        if (tag === "c") {
          const attrs = n[":@"] as Record<string, string> | undefined;
          return (
            (attrs?.["@_t"] === "s"
              ? (shared[Number(content)] ?? content)
              : content) + "\t"
          );
        }
        if (tag === "p" || tag === "row" || tag === "si") return content + "\n";
        if (tag === "br") return "\n";
        return content;
      })
      .join("");
  }
  return walk(parser.parse(xml));
}
export async function documentText(file: string) {
  const type = path.extname(file).slice(1).toLowerCase();
  if (!extensions.includes(type)) throw Error("Unsupported document format.");
  if ((await fs.stat(file)).size > 12 * 1024 * 1024)
    throw Error("Documents are limited to 12 MB.");
  const bytes = await fs.readFile(file);
  let text: string;
  if (type === "pdf") {
    const { PDFParse } = await import("pdf-parse");
    const pdf = new PDFParse({
      data: new Uint8Array(bytes),
      isEvalSupported: false,
    });
    try {
      text = (await pdf.getText()).text;
    } finally {
      await pdf.destroy();
    }
  } else if (textExtensions.includes(type)) {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    if (text.includes("\0")) throw Error("Binary data in text file.");
  } else {
    let total = 0;
    const re = {
      docx: /^word\/document\.xml$/,
      pptx: /^ppt\/slides\/slide\d+\.xml$/,
      xlsx: /^xl\/(?:worksheets\/sheet\d+|sharedStrings)\.xml$/,
    }[type]!;
    const files = unzipSync(bytes, {
      filter: (f) => {
        if (!re.test(f.name)) return false;
        total += f.originalSize;
        if (total > 20 * 1024 * 1024)
          throw Error("Expanded document exceeds 20 MB.");
        return true;
      },
    });
    const shared = files["xl/sharedStrings.xml"]
      ? extract(strFromU8(files["xl/sharedStrings.xml"])).split("\n")
      : [];
    text = Object.keys(files)
      .filter((k) => !k.includes("sharedStrings"))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      .map((k) => extract(strFromU8(files[k]), shared))
      .join("\n");
  }
  if (!text.trim())
    throw Error("No extractable text found; scanned PDFs require OCR.");
  if (text.length > 200000)
    throw Error(
      "Extracted text exceeds 200,000 characters. Import a smaller section.",
    );
  return { title: path.basename(file), body: text };
}

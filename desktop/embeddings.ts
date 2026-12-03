import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { endpoint } from "./guard";
import type { Note } from "../src/shared";
export function sections(text: string) {
  const parts: { start: number; text: string }[] = [];
  for (let start = 0; start < text.length; start += 1000)
    parts.push({ start, text: text.slice(start, start + 1200) });
  return parts;
}
function similarity(a: number[], b: number[]) {
  if (a.length !== b.length) return -1;
  let dot = 0,
    aa = 0,
    bb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    aa += a[i] * a[i];
    bb += b[i] * b[i];
  }
  return dot / (Math.sqrt(aa * bb) || 1);
}
export async function semanticSearch(
  db: DatabaseSync,
  docs: Note[],
  url: string,
  model: string,
  query: string,
) {
  const base = endpoint(url);
  if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(base).hostname))
    throw Error("Embedding search requires a loopback endpoint.");
  const chunks = docs.flatMap((d) =>
    sections(d.body).map((s) => ({ ...s, title: d.title })),
  );
  if (!chunks.length) return [];
  if (chunks.length > 1000)
    throw Error("This local embedding index supports up to 1,000 passages.");
  async function encode(input: string[]) {
    const response = await fetch(`${base}/embeddings`, {
      method: "POST",
      redirect: "error",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model, input }),
      signal: AbortSignal.timeout(60000),
    });
    if (!response.ok)
      throw Error(`Local embedding API: HTTP ${response.status}`);
    const data = (await response.json()).data as {
      index: number;
      embedding: number[];
    }[];
    if (!Array.isArray(data) || data.length !== input.length)
      throw Error("Unexpected embedding count.");
    const vectors = data
      .sort((a, b) => a.index - b.index)
      .map((d) => d.embedding);
    if (
      vectors.some(
        (v) =>
          !Array.isArray(v) ||
          !v.length ||
          v.length > 65536 ||
          !v.every(Number.isFinite),
      )
    )
      throw Error("Invalid embedding vector.");
    return vectors;
  }
  const [q] = await encode([query]);
  const ranked: { title: string; excerpt: string; score: number }[] = [];
  for (let offset = 0; offset < chunks.length; offset += 12) {
    const batch = chunks.slice(offset, offset + 12).map((s) => {
      const key = createHash("sha256")
        .update(JSON.stringify([base, model, s.text]))
        .digest("hex");
      const saved = db
        .prepare("SELECT vector FROM embeddings WHERE key=?")
        .get(key);
      return {
        ...s,
        key,
        vector: saved ? (JSON.parse(String(saved.vector)) as number[]) : null,
      };
    });
    const missing = batch.filter((p) => !p.vector);
    if (missing.length) {
      const vectors = await encode(missing.map((p) => p.text));
      missing.forEach((p, i) => {
        p.vector = vectors[i];
        db.prepare("INSERT OR REPLACE INTO embeddings VALUES(?,?)").run(
          p.key,
          JSON.stringify(p.vector),
        );
      });
    }
    for (const p of batch)
      ranked.push({
        title: `${p.title} · chars ${p.start + 1}–${p.start + p.text.length}`,
        excerpt: p.text,
        score: similarity(q, p.vector!),
      });
  }
  return ranked.sort((a, b) => b.score - a.score).slice(0, 8);
}

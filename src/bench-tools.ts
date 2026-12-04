export const benchTools = [
  "Format JSON",
  "JSON Pointer",
  "CSV to JSON",
  "Inspect URL",
  "Encode Base64",
  "Decode Base64",
  "SHA-256",
  "Unix time",
  "Generate UUIDs",
  "Unique lines",
  "Word frequencies",
  "Color contrast",
] as const;
export type BenchTool = (typeof benchTools)[number];

function csv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [],
    field = "",
    quoted = false,
    closed = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
      continue;
    }
    if (c === ",") {
      row.push(field);
      field = "";
      closed = false;
    } else if (c === "\r" || c === "\n") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      rows.push([...row, field]);
      row = [];
      field = "";
      closed = false;
    } else if (c === '"' && !field && !closed) quoted = true;
    else if (closed || c === '"') throw Error("Misplaced CSV quote.");
    else field += c;
  }
  if (quoted) throw Error("Unclosed CSV quote.");
  if (field || row.length || closed) rows.push([...row, field]);
  return rows;
}
export async function transform(
  tool: BenchTool,
  text: string,
  argument: string,
) {
  if (text.length > 300000) throw Error("Input exceeds 300,000 characters.");
  switch (tool) {
    case "Format JSON":
      return JSON.stringify(JSON.parse(text), null, 2);
    case "JSON Pointer": {
      let value = JSON.parse(text);
      if (argument && !argument.startsWith("/"))
        throw Error("A JSON Pointer starts with /.");
      for (const part of argument.split("/").slice(1)) {
        const key = part.replace(/~1/g, "/").replace(/~0/g, "~");
        if (
          value === null ||
          typeof value !== "object" ||
          !Object.hasOwn(value, key)
        )
          throw Error(`Missing key: ${key}`);
        value = value[key];
      }
      return JSON.stringify(value, null, 2);
    }
    case "CSV to JSON":
      return JSON.stringify(csv(text), null, 2);
    case "Inspect URL": {
      const u = new URL(text.trim());
      return JSON.stringify(
        {
          protocol: u.protocol,
          host: u.host,
          path: u.pathname,
          query: [...u.searchParams],
          fragment: u.hash,
        },
        null,
        2,
      );
    }
    case "Encode Base64":
      return btoa(
        Array.from(new TextEncoder().encode(text), (b) =>
          String.fromCharCode(b),
        ).join(""),
      );
    case "Decode Base64":
      return new TextDecoder("utf8", { fatal: true }).decode(
        Uint8Array.from(atob(text), (c) => c.charCodeAt(0)),
      );
    case "SHA-256":
      return Array.from(
        new Uint8Array(
          await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
        ),
        (n) => n.toString(16).padStart(2, "0"),
      ).join("");
    case "Unix time": {
      if (!/^-?\d{1,13}$/.test(text.trim()))
        throw Error("Enter Unix seconds or a 13-digit millisecond timestamp.");
      const value = Number(text.trim());
      return new Date(
        text.trim().replace("-", "").length === 13 ? value : value * 1000,
      ).toISOString();
    }
    case "Generate UUIDs": {
      const n = Number(text.trim() || 1);
      if (!Number.isInteger(n) || n < 1 || n > 1000)
        throw Error("Enter a count between 1 and 1,000.");
      return Array.from({ length: n }, () => crypto.randomUUID()).join("\n");
    }
    case "Unique lines":
      return [...new Set(text.split(/\r?\n/))].join("\n");
    case "Word frequencies": {
      const counts = new Map<string, number>();
      for (const word of text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [])
        counts.set(word, (counts.get(word) || 0) + 1);
      return [...counts]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .map(([word, n]) => `${n}\t${word}`)
        .join("\n");
    }
    case "Color contrast": {
      const colors = text.trim().split(/\s+/);
      if (
        colors.length !== 2 ||
        !colors.every((c) => /^#[0-9a-f]{6}$/i.test(c))
      )
        throw Error("Enter two #RRGGBB colors separated by a space.");
      const [a, b] = colors
        .map((c) =>
          [0.2126, 0.7152, 0.0722].reduce((sum, k, i) => {
            const v = parseInt(c.slice(1 + 2 * i, 3 + 2 * i), 16) / 255;
            return (
              sum +
              k * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
            );
          }, 0),
        )
        .sort((x, y) => y - x);
      const ratio = (a + 0.05) / (b + 0.05);
      return `${ratio.toFixed(2)}:1 · ${ratio >= 4.5 ? "Pass" : "Fail"} WCAG AA normal text`;
    }
  }
}

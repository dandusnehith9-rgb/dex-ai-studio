import { it, expect } from "vitest";
import { transform, type BenchTool } from "../src/bench-tools";
import { model, providerFailure } from "../desktop/providers";
import { mcpConfig } from "../desktop/mcp";
import { dexAlias, dexModel, defaults } from "../src/shared";

it.each<[BenchTool, string, string, string]>([
  ["Format JSON", '{"a":2}', "", '{\n  "a": 2\n}'],
  ["JSON Pointer", '{"x/y":[3]}', "/x~1y/0", "3"],
  [
    "CSV to JSON",
    'a,"b\nc"\r\n1,"a""b"',
    "",
    JSON.stringify(
      [
        ["a", "b\nc"],
        ["1", 'a"b'],
      ],
      null,
      2,
    ),
  ],
  ["Encode Base64", "✓", "", "4pyT"],
  ["Decode Base64", "4pyT", "", "✓"],
  [
    "SHA-256",
    "abc",
    "",
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
  ],
  ["Unix time", "0", "", "1970-01-01T00:00:00.000Z"],
  ["Unique lines", "a\nb\na", "", "a\nb"],
  ["Word frequencies", "One TWO one", "", "2\tone\n1\ttwo"],
  [
    "Color contrast",
    "#ffffff #000000",
    "",
    "21.00:1 · Pass WCAG AA normal text",
  ],
])("%s transforms local input", async (op, input, arg, expected) =>
  expect(await transform(op, input, arg)).toBe(expected),
);
it("preserves repeated query data and generates independent UUIDs", async () => {
  expect(
    JSON.parse(
      await transform("Inspect URL", "https://example.org/?k=1&k=2", ""),
    ).query,
  ).toEqual([
    ["k", "1"],
    ["k", "2"],
  ]);
  expect(
    new Set((await transform("Generate UUIDs", "3", "")).split("\n")).size,
  ).toBe(3);
});
it("rejects malformed input instead of producing a partial result", async () => {
  await expect(transform("CSV to JSON", '"missing', "")).rejects.toThrow();
  await expect(
    transform("JSON Pointer", "{}", "/constructor"),
  ).rejects.toThrow();
});
it("resolves the DEX-only model alias and classifies provider failures", () => {
  expect(
    model(
      { provider: "DEX DEV AI", url: defaults["DEX DEV AI"], model: dexAlias },
      "",
    ).modelId,
  ).toBe(dexModel);
  expect(providerFailure(401, "Chat")).toContain("Key rejected");
  expect(providerFailure(429, "Chat")).toContain("Rate limit");
});
it("accepts HTTP MCP token references but rejects embedded credentials", () => {
  expect(
    mcpConfig('{"url":"https://example.org/mcp","bearerEnv":"GITHUB_TOKEN"}'),
  ).toHaveProperty("bearerEnv", "GITHUB_TOKEN");
  expect(() =>
    mcpConfig('{"url":"https://example.org/mcp","token":"raw"}'),
  ).toThrow();
});

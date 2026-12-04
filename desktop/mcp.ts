import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { z } from "zod";
import { endpoint } from "./guard";

const config = z
  .object({
    command: z.string().min(1),
    args: z.array(z.string()).max(64).default([]),
    envFrom: z.array(z.string().regex(/^[A-Z_][A-Z0-9_]*$/)).default([]),
  })
  .strict();
export function mcpConfig(value: string) {
  if (!value.trim().startsWith("{")) return endpoint(value);
  const parsed = JSON.parse(value);
  if (parsed && typeof parsed === "object" && "url" in parsed)
    return z
      .object({
        url: z.string().transform(endpoint),
        bearerEnv: z.string().regex(/^[A-Z_][A-Z0-9_]*$/),
      })
      .strict()
      .parse(parsed);
  return config.parse(parsed);
}
export function transport(value: string, cwd: string) {
  const settings = mcpConfig(value);
  if (typeof settings === "string" || "url" in settings) {
    const url = typeof settings === "string" ? settings : settings.url;
    const token =
      typeof settings === "string" ? "" : process.env[settings.bearerEnv];
    if (typeof settings !== "string" && !token)
      throw Error(`Environment variable ${settings.bearerEnv} is not set.`);
    return new StreamableHTTPClientTransport(new URL(url), {
      requestInit: token
        ? { headers: { Authorization: `Bearer ${token}` } }
        : undefined,
      fetch: (u, i) =>
        fetch(u, {
          ...i,
          redirect: "error",
          signal: AbortSignal.any([
            AbortSignal.timeout(30000),
            ...(i?.signal ? [i.signal] : []),
          ]),
        }),
    });
  }
  const env: Record<string, string> = {};
  for (const name of [
    "PATH",
    "SystemRoot",
    "TEMP",
    "USERPROFILE",
    ...settings.envFrom,
  ]) {
    const v = process.env[name];
    if (v) env[name] = v;
  }
  return new StdioClientTransport({
    command: settings.command,
    args: settings.args,
    env,
    cwd: cwd || undefined,
    stderr: "ignore",
  });
}

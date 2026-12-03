import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import type { Profile } from "../src/shared";
import { endpoint } from "./guard";
const noRedirect: typeof fetch = (input, init) =>
  fetch(input, { ...init, redirect: "error" });
export function model(p: Profile, key: string) {
  const options = { apiKey: key, baseURL: endpoint(p.url), fetch: noRedirect };
  if (p.provider.includes("Anthropic"))
    return createAnthropic(options)(p.model);
  if (p.provider === "Gemini")
    return createGoogleGenerativeAI(options)(p.model);
  if (p.provider === "OpenAI") return createOpenAI(options).chat(p.model);
  return createOpenAICompatible({
    ...options,
    name: p.provider,
    includeUsage: [
      "OpenRouter",
      "Ollama",
      "LM Studio",
      "llama.cpp",
      "vLLM",
      "Groq",
      "DeepSeek",
    ].includes(p.provider),
  })(p.model);
}
type ModelRecord = {
  id?: string;
  name?: string;
  context_length?: number;
  inputTokenLimit?: number;
  pricing?: Record<string, string>;
  supported_parameters?: string[];
  supportedGenerationMethods?: string[];
  architecture?: { input_modalities?: string[] };
  capabilities?: { image_input?: { supported: boolean } };
};
export async function catalogue(
  p: Profile,
  key: string,
): Promise<ModelRecord[]> {
  const headers: Record<string, string> = {};
  if (p.provider.includes("Anthropic")) {
    headers["anthropic-version"] = "2023-06-01";
    headers["x-api-key"] = key;
  } else if (p.provider === "Gemini") headers["x-goog-api-key"] = key;
  else if (key) headers.Authorization = `Bearer ${key}`;
  const r = await noRedirect(`${endpoint(p.url)}/models`, {
    headers,
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) throw Error(`Model discovery: HTTP ${r.status} ${r.statusText}`);
  const data = await r.json();
  if (p.provider === "Gemini")
    return data.models
      .filter((m: { supportedGenerationMethods: string[] }) =>
        m.supportedGenerationMethods?.includes("generateContent"),
      )
      .map((m: { name: string }) => ({
        ...m,
        id: m.name.replace(/^models\//, ""),
      }));
  if (!Array.isArray(data.data))
    throw Error("Endpoint did not return a model list.");
  return data.data;
}
export async function discover(p: Profile, key: string) {
  return (await catalogue(p, key)).map((m) => m.id).filter(Boolean);
}
export async function inspectModel(p: Profile, key: string) {
  if (p.provider === "Ollama") {
    const r = await noRedirect(`${new URL(endpoint(p.url)).origin}/api/show`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: p.model }),
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) throw Error(`Model inspection: HTTP ${r.status}`);
    const d = await r.json();
    return {
      vision: d.capabilities?.includes("vision") ?? null,
      tools: d.capabilities?.includes("tools") ?? null,
      context:
        d.model_info?.[
          `${d.model_info?.["general.architecture"]}.context_length`
        ] ?? null,
      details: d.details,
      license: d.license,
    };
  }
  const m = (await catalogue(p, key)).find((m) => m.id === p.model);
  if (!m) throw Error("Model not found in discovery response.");
  return {
    vision:
      m.architecture?.input_modalities?.includes("image") ??
      m.capabilities?.image_input?.supported ??
      null,
    tools: m.supported_parameters?.includes("tools") ?? null,
    context: m.context_length ?? m.inputTokenLimit ?? null,
    pricing: m.pricing,
  };
}

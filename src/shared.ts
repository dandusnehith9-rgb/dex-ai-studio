export const defaults = {
  Ollama: "http://127.0.0.1:11434/v1",
  "LM Studio": "http://127.0.0.1:1234/v1",
  "llama.cpp": "http://127.0.0.1:8080/v1",
  vLLM: "http://127.0.0.1:8000/v1",
  OpenAI: "https://api.openai.com/v1",
  Anthropic: "https://api.anthropic.com/v1",
  Gemini: "https://generativelanguage.googleapis.com/v1beta",
  OpenRouter: "https://openrouter.ai/api/v1",
  "NVIDIA NIM": "https://integrate.api.nvidia.com/v1",
  DeepSeek: "https://api.deepseek.com/v1",
  "Z.ai": "https://api.z.ai/api/paas/v4",
  Mistral: "https://api.mistral.ai/v1",
  Groq: "https://api.groq.com/openai/v1",
  Cerebras: "https://api.cerebras.ai/v1",
  Together: "https://api.together.xyz/v1",
  Fireworks: "https://api.fireworks.ai/inference/v1",
  xAI: "https://api.x.ai/v1",
  "Custom OpenAI": "",
  "Custom Anthropic": "",
  "DEX DEV AI": "http://127.0.0.1:3000/v1",
};
export type Provider = keyof typeof defaults;
export const dexModel = "nvidia/nemotron-3.5-lightning-30b-a3b";
export const dexAlias = "dexdevai/nemotron";
export type Profile = {
  provider: Provider;
  url: string;
  model: string;
  hasKey?: boolean;
};
export type Chat = {
  mode?: string;
  id: string;
  title: string;
  provider: Provider;
  model: string;
  pinned: number;
  archived: number;
};
export type Message = {
  role: "user" | "assistant";
  content: string;
  image?: string | null;
};
export type Note = { id: string; kind: string; title: string; body: string };
export type Project = {
  id: string;
  name: string;
  folder: string;
  instructions: string;
  provider: Provider;
  model: string;
  entries: string[];
};
export type State = {
  defaultProvider: string;
  rules: import("./router").Rules;
  profiles: Profile[];
  chats: Chat[];
  notes: Note[];
  projects: Project[];
  projectId: string;
  workspace: string;
};
export type StreamEvent = { id: string; text: string };
export type FileEntry = { name: string; dir: boolean };
export interface API {
  call<T>(action: string, args?: unknown): Promise<T>;
  listen(fn: (event: StreamEvent) => void): () => void;
}
declare global {
  interface Window {
    dex: API;
  }
}

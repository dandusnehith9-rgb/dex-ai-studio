import type { Profile, Provider } from "./shared";
export const intents = [
  "General",
  "Coding",
  "Reasoning",
  "Private",
  "Research",
] as const;
export type Intent = (typeof intents)[number];
export type Rules = Partial<
  Record<Intent, { provider: Provider; model: string }>
>;
export function route(
  prompt: string,
  intent: Intent | "Automatic",
  rules: Rules,
  profiles: Profile[],
) {
  const category =
    intent !== "Automatic"
      ? intent
      : /\b(private|confidential|offline)\b/i.test(prompt)
        ? "Private"
        : /\b(code|debug|refactor|compile|function|typescript|script)\b/i.test(
              prompt,
            )
          ? "Coding"
          : /\b(research|sources|cite)\b/i.test(prompt)
            ? "Research"
            : /\b(analyze|prove|reason|derive)\b/i.test(prompt)
              ? "Reasoning"
              : "General";
  const selected = rules[category];
  if (!selected)
    throw Error(`Configure a ${category} routing rule in Settings first.`);
  const p = profiles.find((p) => p.provider === selected.provider);
  if (!p?.url || !selected.model)
    throw Error("The selected route is not configured.");
  if (
    category === "Private" &&
    !["127.0.0.1", "localhost", "[::1]"].includes(new URL(p.url).hostname)
  )
    throw Error("Private routes require a loopback endpoint.");
  return { ...selected, category };
}

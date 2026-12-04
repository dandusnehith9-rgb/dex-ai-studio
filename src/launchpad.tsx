import { useState } from "react";
import { ArrowUp, FolderOpen, Paperclip, X } from "lucide-react";
import { call, Notice, useTask } from "./ui";
import type { Provider, State } from "./shared";

type Pick = { provider: Provider; model: string };
const shortcuts: Record<string, string> = {
  "/workspace": "Coding Workspace",
  "/models": "AI Models",
  "/history": "Search",
  "/settings": "Settings",
};
export function Launchpad({
  state,
  pick,
  select,
  nav,
  refresh,
  start,
  ctrlSend,
}: {
  state: State;
  pick: Pick;
  select: (p: Pick) => void;
  nav: (page: string) => void;
  refresh: () => Promise<void>;
  start: (text: string, mode: string, context: string) => Promise<void>;
  ctrlSend: boolean;
}) {
  const [text, setText] = useState(
      () => sessionStorage.getItem("dex.home.draft") || "",
    ),
    [mode, setMode] = useState("Agent"),
    [file, setFile] = useState<{ title: string; body: string } | null>(null);
  const { task, error, busy } = useTask();
  const matches = text.startsWith("/")
    ? Object.keys(shortcuts).filter((s) => s.startsWith(text.trim()))
    : [];
  async function submit() {
    const value = text.trim();
    if (!value) return;
    if (Object.hasOwn(shortcuts, value)) {
      nav(shortcuts[value]);
      return;
    }
    if (!pick.model) {
      nav("AI Models");
      return;
    }
    await start(value, mode, file ? `${file.title}\n${file.body}` : "");
    sessionStorage.removeItem("dex.home.draft");
  }
  return (
    <section className="launchpad">
      <div className="launch-inner">
        <h1>
          DEX<span> AI STUDIOS</span>
        </h1>
        <div className="launch-box">
          <textarea
            aria-label="Start a session"
            placeholder="Ask anything, or type / for shortcuts…"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              sessionStorage.setItem("dex.home.draft", e.target.value);
            }}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                (!ctrlSend || e.ctrlKey || e.metaKey) &&
                !e.nativeEvent.isComposing &&
                !busy
              ) {
                e.preventDefault();
                void task(submit);
              }
            }}
          />
          {matches.length > 0 && (
            <div className="shortcuts">
              {matches.map((s) => (
                <button key={s} onClick={() => nav(shortcuts[s])}>
                  {s}
                </button>
              ))}
            </div>
          )}
          {file && (
            <button onClick={() => setFile(null)}>
              {file.title}
              <X size={13} />
            </button>
          )}
          <div className="launch-tools">
            <button
              title="Attach context file"
              disabled={busy}
              onClick={() =>
                task(async () => {
                  const f = await call<typeof file>("importText");
                  if (f) setFile(f);
                })
              }
            >
              <Paperclip size={16} />
            </button>
            <select
              aria-label="Session mode"
              value={mode}
              onChange={(e) => setMode(e.target.value)}
            >
              {["Chat", "Agent", "Coding", "Research", "Assistant"].map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
            {state.profiles.some((p) => p.model) ? (
              <select
                aria-label="Configured model"
                value={pick.provider}
                onChange={(e) => {
                  const p = state.profiles.find(
                    (p) => p.provider === e.target.value,
                  );
                  if (p) select(p);
                }}
              >
                {state.profiles
                  .filter((p) => p.model || p.provider === pick.provider)
                  .map((p) => (
                    <option key={p.provider} value={p.provider}>
                      {p.provider} / {p.model || "No model"}
                    </option>
                  ))}
              </select>
            ) : (
              <button onClick={() => nav("AI Models")}>
                Set up AI provider
              </button>
            )}
            <button
              className="launch-send"
              aria-label="Start session"
              disabled={
                !text.trim() ||
                busy ||
                (!pick.model && !Object.hasOwn(shortcuts, text.trim()))
              }
              onClick={() => task(submit)}
            >
              <ArrowUp size={17} />
            </button>
          </div>
        </div>
        <div className="launch-meta">
          <span>
            {["Agent", "Coding", "Assistant"].includes(mode)
              ? "Files + PowerShell · approval required"
              : "Text only · select Agent for tools"}
          </span>
          <button
            onClick={() =>
              task(async () => {
                await call("workspace");
                await refresh();
              })
            }
          >
            <FolderOpen size={14} />
            Choose workspace
          </button>
          <span title={state.workspace}>
            {state.workspace || "Personal workspace"}
          </span>
        </div>
        {!state.profiles.some((p) => p.model) && (
          <div className="launch-onboard">
            <span>Connect your first model</span> ·{" "}
            <button onClick={() => nav("Setup")}>Guided setup</button>
          </div>
        )}
        <Notice>{error}</Notice>
      </div>
    </section>
  );
}

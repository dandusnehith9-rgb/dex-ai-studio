import { useEffect, useRef, useState } from "react";
import { benchTools, transform, type BenchTool } from "./bench-tools";
import { Title, Notice, useTask } from "./ui";
import type { Chat } from "./shared";

export const switches = {
  dense: "Compact spacing",
  contrast: "High contrast",
  wrap: "Wrap code blocks",
  motion: "Reduce motion",
  send: "Require Ctrl+Enter to send",
  large: "Larger interface text",
};
export type Switch = keyof typeof switches;
export function usePreferences() {
  const [prefs, set] = useState<Partial<Record<Switch, boolean>>>(() => {
    try {
      return JSON.parse(localStorage.getItem("dex.ui") || "{}") || {};
    } catch {
      return {};
    }
  });
  function toggle(k: Switch) {
    const next = { ...prefs, [k]: !prefs[k] };
    set(next);
    localStorage.setItem("dex.ui", JSON.stringify(next));
  }
  return { prefs, toggle };
}
export function Bench() {
  const [tool, choose] = useState<BenchTool>("Format JSON"),
    [text, input] = useState(""),
    [arg, parameter] = useState(""),
    [result, output] = useState("");
  const { task, error, busy } = useTask();
  return (
    <>
      <Title tag="LOCAL UTILITIES" title="Developer bench">
        Runs on this device. No model or network connection needed.
      </Title>
      <fieldset disabled={busy} className="card stack">
        <label>
          Operation
          <select
            value={tool}
            onChange={(e) => {
              choose(e.target.value as BenchTool);
              output("");
            }}
          >
            {benchTools.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label>
          Input
          <textarea
            value={text}
            onChange={(e) => {
              input(e.target.value);
              output("");
            }}
            rows={7}
            maxLength={300000}
          />
        </label>
        {tool === "JSON Pointer" && (
          <label>
            Pointer
            <input
              value={arg}
              onChange={(e) => {
                parameter(e.target.value);
                output("");
              }}
              placeholder="/items/0/name"
            />
          </label>
        )}
        <button
          onClick={() =>
            task(async () => {
              output("");
              output(await transform(tool, text, arg));
            })
          }
        >
          Run locally
        </button>
        <Notice>{error}</Notice>
        <label>
          Result
          <textarea readOnly rows={8} value={result} />
        </label>
        <button
          disabled={!result}
          onClick={() => task(() => navigator.clipboard.writeText(result))}
        >
          Copy result
        </button>
      </fieldset>
    </>
  );
}
export function Switcher({
  pages,
  chats,
  go,
  resume,
  close,
}: {
  pages: string[];
  chats: Chat[];
  go: (p: string) => void;
  resume: (c: Chat) => void;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [q, query] = useState("");
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  const match = (s: string) => s.toLowerCase().includes(q.toLowerCase());
  const choices = [
    ...pages
      .filter(match)
      .map((p) => ({ name: p, tag: "Page", run: () => go(p) })),
    ...chats
      .filter((c) => match(c.title))
      .map((c) => ({
        name: c.title,
        tag: c.archived ? "Archived" : "Session",
        run: () => resume(c),
      })),
  ].slice(0, 50);
  function select(run: () => void) {
    close();
    run();
  }
  return (
    <dialog
      ref={ref}
      onCancel={close}
      className="switcher"
      aria-label="Quick switcher"
    >
      <div className="row">
        <input
          autoFocus
          aria-label="Find page or session"
          placeholder="Find a page or session…"
          value={q}
          onChange={(e) => query(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && choices.length) select(choices[0].run);
          }}
        />
        <button onClick={close}>Esc</button>
      </div>
      {choices.map((c, i) => (
        <button key={i} onClick={() => select(c.run)}>
          <span>{c.name}</span>
          <small>{c.tag}</small>
        </button>
      ))}
      {!choices.length && <p>No matching pages or sessions.</p>}
    </dialog>
  );
}

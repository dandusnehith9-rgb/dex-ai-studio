import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import type { State, Provider, Profile } from "./shared";
export const call = window.dex.call;
export function useTask() {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function task(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(
        String(e).replace(
          /^Error: Error invoking remote method 'dex:call': Error: /,
          "",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  return { error, busy, task };
}
export function Notice({ children }: { children?: ReactNode }) {
  return children ? <aside role="status">{children}</aside> : null;
}
export function Title({
  tag,
  title,
  children,
}: {
  tag: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <header>
      <small>{tag}</small>
      <h1>{title}</h1>
      <p>{children}</p>
    </header>
  );
}
export type PanelProps = { state: State; refresh: () => Promise<void> };
export function ModelFields({
  profiles,
  value,
  onChange,
}: {
  profiles: Profile[];
  value: { provider: Provider; model: string };
  onChange: (v: { provider: Provider; model: string }) => void;
}) {
  return (
    <>
      <label>
        Provider
        <select
          value={value.provider}
          onChange={(e) => {
            const p = profiles.find((p) => p.provider === e.target.value)!;
            onChange({ provider: p.provider, model: p.model });
          }}
        >
          {profiles.map((p) => (
            <option key={p.provider}>{p.provider}</option>
          ))}
        </select>
      </label>
      <label>
        Model ID
        <input
          value={value.model}
          onChange={(e) => onChange({ ...value, model: e.target.value })}
          placeholder="Enter exact model ID"
        />
      </label>
    </>
  );
}
export function useStream(id: string) {
  const [text, set] = useState("");
  useEffect(() => {
    set("");
    let buffer = "",
      first = true,
      frame = 0;
    const off = window.dex.listen((e) => {
      if (e.id !== id) return;
      if (first) {
        first = false;
        set(e.text);
        return;
      }
      buffer += e.text;
      if (!frame)
        frame = requestAnimationFrame(() => {
          const chunk = buffer;
          buffer = "";
          frame = 0;
          set((t) => t + chunk);
        });
    });
    return () => {
      off();
      cancelAnimationFrame(frame);
    };
  }, [id]);
  return text;
}

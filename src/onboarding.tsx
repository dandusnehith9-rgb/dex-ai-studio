import { useState } from "react";
import { Models } from "./panels";
import { call, Notice, Title, useTask, type PanelProps } from "./ui";
import type { Profile, Provider } from "./shared";
export function Onboarding({
  state,
  refresh,
  finish,
}: { finish: (p: Profile) => void } & PanelProps) {
  const [step, S] = useState(1),
    [initial, I] = useState<Provider>("Ollama"),
    [choice, C] = useState<Provider>();
  const { task, error } = useTask(),
    configured = state.profiles.filter((p) => p.model);
  return (
    <>
      <Title
        tag={`FIRST RUN / ${step} OF 3`}
        title={
          [
            "Choose your runtime",
            "Configure your provider",
            "Set your workspace",
          ][step - 1]
        }
      />
      {step === 1 && (
        <div className="grid">
          {(
            ["Ollama", "LM Studio", "OpenAI", "Custom OpenAI"] as Provider[]
          ).map((p, i) => (
            <button
              className="metric"
              key={p}
              onClick={() => {
                I(p);
                S(2);
              }}
            >
              <small>{i < 2 ? "Local runtime" : "Cloud or custom API"}</small>
              <strong>{p}</strong>
            </button>
          ))}
        </div>
      )}
      {step === 2 && (
        <>
          <Models state={state} refresh={refresh} initial={initial} />
          <button disabled={!configured.length} onClick={() => S(3)}>
            Continue with saved configuration →
          </button>
        </>
      )}
      {step === 3 && (
        <section className="card stack">
          <label>
            Default model
            <select
              value={choice || configured[0]?.provider}
              onChange={(e) => C(e.target.value as Provider)}
            >
              {configured.map((p) => (
                <option value={p.provider} key={p.provider}>
                  {p.provider} / {p.model}
                </option>
              ))}
            </select>
          </label>
          <p>{state.workspace || "A folder is optional for chat."}</p>
          <button
            onClick={() =>
              task(async () => {
                await call("workspace");
                await refresh();
              })
            }
          >
            Choose workspace folder
          </button>
          <button
            onClick={() =>
              task(async () => {
                const p =
                  configured.find((p) => p.provider === choice) ||
                  configured[0];
                await call("defaultProvider", p.provider);
                await refresh();
                finish(p);
              })
            }
          >
            Finish and open chat
          </button>
        </section>
      )}
      {step > 1 && <button onClick={() => S(step - 1)}>Back</button>}
      <Notice>{error}</Notice>
    </>
  );
}

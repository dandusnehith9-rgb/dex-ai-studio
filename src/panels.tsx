import { useEffect, useState } from "react";
import {
  defaults,
  dexModel,
  dexAlias,
  type Note,
  type Provider,
} from "./shared";
import {
  call,
  Title,
  Notice,
  useTask,
  useStream,
  ModelFields,
  type PanelProps,
} from "./ui";
export function Models({
  state,
  refresh,
  initial = "Ollama",
}: {
  state: PanelProps["state"];
  refresh: PanelProps["refresh"];
  initial?: Provider;
}) {
  const [provider, P] = useState<Provider>(initial),
    p = state.profiles.find((v) => v.provider === provider)!;
  const [url, U] = useState(p.url),
    [model, M] = useState(p.model),
    [key, K] = useState(""),
    [found, F] = useState<string[]>([]),
    [status, S] = useState("");
  const { busy, error, task } = useTask(),
    progress = useStream("ollama");
  useEffect(() => {
    U(p.url);
    M(p.model);
    K("");
    F([]);
    S("");
  }, [provider]);
  async function save() {
    await call("profile", { provider, url, model, ...(key ? { key } : {}) });
    K("");
    await refresh();
    S("Configuration saved.");
  }
  return (
    <>
      <Title tag="CONNECTIONS" title="AI Models">
        Connect a runtime, discover its models, then save your preferred model
        ID.
      </Title>
      <section className="card stack">
        <label>
          Provider
          <select
            value={provider}
            onChange={(e) => P(e.target.value as Provider)}
          >
            {Object.keys(defaults).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          API endpoint
          <input value={url} onChange={(e) => U(e.target.value)} />
        </label>
        <label>
          API key • encrypted on this device
          <input
            type="password"
            autoComplete="off"
            placeholder={
              p.hasKey
                ? "Saved • leave blank to keep"
                : "Optional for local runtimes"
            }
            value={key}
            onChange={(e) => K(e.target.value)}
          />
        </label>
        <label>
          Preferred model
          <input
            list="discovered"
            value={model}
            onChange={(e) => M(e.target.value)}
            placeholder="Model ID"
          />
          <datalist id="discovered">
            {found.map((id) => (
              <option key={id}>{id}</option>
            ))}
          </datalist>
        </label>
        <div className="row">
          {provider === "DEX DEV AI" && (
            <button
              onClick={() => {
                U(defaults[provider]);
                M(dexAlias);
                S(
                  `Preset: ${dexAlias} → ${dexModel}. Save to use; Discover models tests availability. DEX_DEV_AI_KEY is read only for the preset endpoint.`,
                );
              }}
            >
              Use Nemotron preset
            </button>
          )}
          <button disabled={busy} onClick={() => task(save)}>
            Save configuration
          </button>
          <button
            disabled={busy}
            onClick={() =>
              task(async () => {
                await save();
                const ids = await call<string[]>("discover", provider);
                F(ids);
                S(`Connected • ${ids.length} models`);
                if (!model && ids.length) M(ids[0]);
              })
            }
          >
            Discover models
          </button>
          {["Ollama", "LM Studio"].includes(provider) && (
            <button
              disabled={busy}
              onClick={() =>
                task(async () => {
                  const result = await call<{ url: string; ids: string[] }>(
                    "detectLocal",
                    provider,
                  );
                  U(result.url);
                  F(result.ids);
                  if (result.ids.length) M(result.ids[0]);
                  S(`Verified local server • ${result.url}. Save to use it.`);
                })
              }
            >
              Detect local server
            </button>
          )}
          <button
            disabled={busy || !model}
            onClick={() =>
              task(async () => {
                await save();
                S(
                  JSON.stringify(
                    await call("inspectModel", { provider, model }),
                    null,
                    2,
                  ),
                );
              })
            }
          >
            Inspect capabilities & pricing
          </button>
          {p.hasKey && (
            <button
              onClick={() =>
                task(async () => {
                  await call("profile", { provider, url, model, key: "" });
                  await refresh();
                })
              }
            >
              Forget key
            </button>
          )}
        </div>
        {found.length > 0 && (
          <select
            aria-label="Discovered models"
            onChange={(e) => M(e.target.value)}
            value={model}
          >
            <option value="">Select discovered model</option>
            {found.map((id) => (
              <option key={id}>{id}</option>
            ))}
          </select>
        )}
        <Notice>{error || status}</Notice>
      </section>
      {provider === "Ollama" && (
        <section className="card">
          <h2>Local model center</h2>
          <p>
            Ollama must be running. Inference speed and model capacity depend on
            your hardware.
          </p>
          <div className="row">
            {["list", "show", "pull", "remove"].map((op) => (
              <button
                disabled={busy}
                key={op}
                onClick={() =>
                  task(async () => {
                    await save();
                    const result = await call<string>("ollama", {
                      op,
                      name: model,
                    });
                    S(result || "Request finished.");
                  })
                }
              >
                {op}
              </button>
            ))}
          </div>
          {progress && <pre>{progress.slice(-3000)}</pre>}
        </section>
      )}
    </>
  );
}
export function Library({
  kind,
  state,
  refresh,
  attach,
}: { kind: string; attach: (s: string) => void } & PanelProps) {
  const blank = () => ({
    id: crypto.randomUUID() as string,
    kind,
    title: "",
    body: kind === "Skills" ? "---\nname: \ndescription: \n---\n" : "",
  });
  const [embedModel, setEmbedModel] = useState(""),
    [embedProvider, setEmbedProvider] = useState("LM Studio");
  const [item, I] = useState<Note>(blank),
    [query, Q] = useState(""),
    { error, task } = useTask();
  const [passages, setPassages] = useState<
    { title: string; excerpt: string }[]
  >([]);
  return (
    <>
      <Title tag="WORKSPACE LIBRARY" title={kind}>
        Saved on this device. Select an entry to edit it or use its contents in
        a chat.
      </Title>
      <div className="columns">
        <section className="card stack">
          <input
            placeholder="Search title or content"
            value={query}
            onChange={(e) => Q(e.target.value)}
          />
          <button onClick={() => I(blank())}>+ New entry</button>
          {kind === "Skills" && (
            <label>
              Skill catalogue
              <select
                value=""
                onChange={(e) => {
                  const name = e.target.value as keyof typeof skillRecipes;
                  if (name)
                    I({ ...blank(), title: name, body: skillText(name) });
                }}
              >
                <option value="">Choose a recipe</option>
                {Object.keys(skillRecipes).map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
          )}
          {kind === "Skills" && (
            <button
              onClick={() =>
                task(async () => {
                  const body = await call<string>("githubSkill", query.trim());
                  I({
                    ...blank(),
                    title:
                      body.match(/^name:\s*(.+)$/m)?.[1] || "Imported skill",
                    body,
                  });
                })
              }
            >
              Import raw GitHub SKILL.md from search field
            </button>
          )}
          {kind === "Knowledge Base" && (
            <>
              <details>
                <summary>Local embedding search</summary>
                <div className="stack">
                  <select
                    value={embedProvider}
                    onChange={(e) => setEmbedProvider(e.target.value)}
                  >
                    {["LM Studio", "Ollama", "llama.cpp", "vLLM"].map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                  <input
                    value={embedModel}
                    onChange={(e) => setEmbedModel(e.target.value)}
                    placeholder="Installed embedding model ID"
                  />
                  <button
                    disabled={!embedModel || !query}
                    onClick={() =>
                      task(async () =>
                        setPassages(
                          await call("semanticSearch", {
                            model: embedModel,
                            provider: embedProvider,
                            query,
                          }),
                        ),
                      )
                    }
                  >
                    Retrieve semantically
                  </button>
                </div>
              </details>
              <button
                onClick={() =>
                  task(async () => setPassages(await call("retrieve", query)))
                }
              >
                Retrieve cited passages
              </button>
              {passages.map((s, i) => (
                <button
                  key={i}
                  onClick={() => attach(`[${s.title}]\n${s.excerpt}`)}
                >
                  {s.title}: {s.excerpt}
                </button>
              ))}
            </>
          )}
          {state.notes
            .filter(
              (n) =>
                n.kind === kind &&
                (n.title + n.body).toLowerCase().includes(query.toLowerCase()),
            )
            .map((n) => (
              <button key={n.id} onClick={() => I(n)}>
                {n.title}
              </button>
            ))}
        </section>
        <section className="card stack">
          <input
            placeholder="Title"
            value={item.title}
            onChange={(e) => I({ ...item, title: e.target.value })}
          />
          <textarea
            rows={13}
            placeholder="Write instructions, reference material, or a reusable prompt…"
            value={item.body}
            onChange={(e) => I({ ...item, body: e.target.value })}
          />
          <div className="row">
            <button
              onClick={() =>
                task(async () => {
                  await call("note", item);
                  await refresh();
                })
              }
            >
              Save
            </button>
            <button
              onClick={() =>
                task(async () => {
                  const file = await call<Pick<Note, "title" | "body"> | null>(
                    "importText",
                  );
                  if (file) I({ ...blank(), ...file });
                })
              }
            >
              Import text
            </button>
            <button onClick={() => attach(`${item.title}\n${item.body}`)}>
              Use in chat
            </button>
            <button
              onClick={() =>
                task(async () => {
                  await call("removeNote", item.id);
                  I(blank());
                  await refresh();
                })
              }
            >
              Delete entry
            </button>
          </div>
          <Notice>{error}</Notice>
        </section>
      </div>
    </>
  );
}
type PanelResult = { id: string; text: string; status: string };
export function Arena({ state, refresh }: PanelProps) {
  const [groupName, setGroupName] = useState("");
  const [prompt, P] = useState(""),
    [group, G] = useState(
      [...state.profiles]
        .sort((a, b) => Number(!!b.model) - Number(!!a.model))
        .slice(0, 2)
        .map((p) => ({ provider: p.provider, model: p.model })),
    ),
    [result, R] = useState<PanelResult[]>([]);
  const { busy, error, task } = useTask();
  useEffect(
    () =>
      window.dex.listen((e) =>
        R((old) =>
          old.map((r) => (r.id === e.id ? { ...r, text: r.text + e.text } : r)),
        ),
      ),
    [],
  );
  async function compare() {
    const jobs = group.map(() => ({
      id: crypto.randomUUID(),
      text: "",
      status: "Streaming…",
    }));
    R(jobs);
    await Promise.all(
      group.map(async (p, i) => {
        const start = performance.now();
        let status = "";
        try {
          const u = await call<{
            tokens: number | null;
            inputTokens: number | null;
            outputTokens: number | null;
          }>("generate", {
            ...p,
            job: jobs[i].id,
            prompt,
            mode: "Chat",
          });
          status = `${((performance.now() - start) / 1000).toFixed(1)}s • ${u.tokens ?? "Unknown"} tokens`;
          if (
            p.provider === "OpenRouter" &&
            u.inputTokens !== null &&
            u.outputTokens !== null
          ) {
            const caps = await call<{
              pricing?: { prompt?: string; completion?: string };
            }>("inspectModel", p).catch(() => null);
            if (caps?.pricing?.prompt && caps.pricing.completion)
              status += ` • est. $${(u.inputTokens * Number(caps.pricing.prompt) + u.outputTokens * Number(caps.pricing.completion)).toFixed(6)}`;
          }
        } catch (e) {
          status = String(e);
        }
        R((old) => old.map((r, j) => (j === i ? { ...r, status } : r)));
      }),
    );
  }
  return (
    <>
      <Title tag="EVALUATION" title="Model Arena">
        Compare the same prompt across explicitly selected providers.
      </Title>
      <textarea
        rows={3}
        placeholder="Comparison prompt"
        value={prompt}
        onChange={(e) => P(e.target.value)}
      />
      <div className="row">
        <input
          value={groupName}
          onChange={(e) => setGroupName(e.target.value)}
          placeholder="Model group name"
        />
        <button
          disabled={busy || !groupName || group.some((p) => !p.model)}
          onClick={() =>
            task(async () => {
              await call("note", {
                id: crypto.randomUUID(),
                kind: "Model Group",
                title: groupName,
                body: JSON.stringify(group),
              });
              await refresh();
            })
          }
        >
          Save group
        </button>
        {state.notes
          .filter((n) => n.kind === "Model Group")
          .map((n) => (
            <button
              key={n.id}
              disabled={busy}
              onClick={() => {
                G(JSON.parse(n.body));
                R([]);
                setGroupName(n.title);
              }}
            >
              {n.title}
            </button>
          ))}
        <button
          disabled={busy || !prompt || group.some((x) => !x.model)}
          onClick={() => task(compare)}
        >
          Run comparison
        </button>
        <button
          disabled={busy || group.length >= 6}
          onClick={() => G([...group, { ...group[0] }])}
        >
          Add model
        </button>
      </div>
      <div className="grid">
        {group.map((p, i) => (
          <section className="card stack" key={i}>
            <small>MODEL {i + 1}</small>
            <ModelFields
              profiles={state.profiles}
              value={p}
              onChange={(v) => {
                if (!busy) {
                  G(group.map((x, j) => (i === j ? v : x)));
                  R([]);
                }
              }}
            />
            <pre>{result[i]?.text}</pre>
            <p>{result[i]?.status}</p>
            {result[i]?.text && (
              <div className="row">
                <button
                  onClick={() =>
                    void navigator.clipboard.writeText(result[i].text)
                  }
                >
                  Copy
                </button>
                <button
                  onClick={() =>
                    task(() =>
                      call("saveText", {
                        title: p.model,
                        body: result[i].text,
                      }),
                    )
                  }
                >
                  Export
                </button>
              </div>
            )}
            {result[i]?.text && (
              <button
                onClick={() =>
                  task(async () => {
                    await call("note", {
                      id: crypto.randomUUID(),
                      kind: "Model Arena",
                      title: prompt.slice(0, 100),
                      body: JSON.stringify(
                        { prompt, group, result, preferred: i },
                        null,
                        2,
                      ),
                    });
                    await refresh();
                  })
                }
              >
                Save as preferred
              </button>
            )}
          </section>
        ))}
      </div>
      <Notice>{error}</Notice>
      {state.notes
        .filter((n) => n.kind === "Model Arena")
        .map((n) => (
          <details key={n.id}>
            <summary>{n.title}</summary>
            <pre>{n.body}</pre>
          </details>
        ))}
    </>
  );
}
export function MCP({ state, refresh }: PanelProps) {
  const [sessions, setSessions] = useState<string[]>([]);
  const [url, U] = useState(""),
    [connected, C] = useState(""),
    [data, D] = useState(""),
    [name, N] = useState(""),
    [args, A] = useState("{}"),
    { task, error, busy } = useTask();
  useEffect(() => {
    let active = true;
    const sync = (list: string[]) => {
      if (active) {
        setSessions(list);
        C((old) => (list.includes(old) ? old : ""));
      }
    };
    const off = window.dex.listen((e) => {
      if (e.id === "mcp:sessions") sync(JSON.parse(e.text));
    });
    void call<string[]>("mcpSessions")
      .then(sync)
      .catch(() => {});
    return () => {
      active = false;
      off();
    };
  }, []);
  return (
    <>
      <Title tag="EXTENSIONS" title="MCP Servers">
        Inspect and call tools using Streamable HTTP or a local stdio process.
        Server responses are untrusted reference data.
      </Title>
      <section className="card stack">
        <label>
          Server URL or transport JSON
          <input
            value={url}
            onChange={(e) => U(e.target.value)}
            placeholder="http://127.0.0.1:3000/mcp"
          />
        </label>
        <div className="row">
          <button
            disabled={busy}
            onClick={() =>
              task(async () => {
                const r = await call("mcpConnect", url);
                if (r) {
                  setSessions(await call("mcpSessions"));
                  C(url);
                  D(JSON.stringify(r, null, 2));
                }
              })
            }
          >
            Connect & inspect
          </button>
          <button
            onClick={() =>
              task(async () => {
                await call("note", {
                  id: crypto.randomUUID(),
                  kind: "MCP Servers",
                  title: url,
                  body: url,
                });
                await refresh();
              })
            }
          >
            Bookmark
          </button>
          {connected && (
            <button
              onClick={() =>
                task(async () => {
                  await call("mcpClose", connected);
                  C("");
                  D("");
                })
              }
            >
              Disconnect
            </button>
          )}
        </div>
        {sessions.length > 0 && (
          <div className="stack">
            <small>Active MCP connections</small>
            {sessions.map((s) => (
              <button
                key={s}
                onClick={() => {
                  U(s);
                  C(s);
                  D("");
                  N("");
                }}
              >
                {s.startsWith("{")
                  ? s.includes('"command"')
                    ? "stdio"
                    : "HTTP"
                  : "HTTP"}{" "}
                · {s}
              </button>
            ))}
          </div>
        )}
        {state.notes
          .filter((n) => n.kind === "MCP Servers")
          .map((n) => (
            <button key={n.id} onClick={() => U(n.body)}>
              {n.title}
            </button>
          ))}
        {connected && (
          <>
            <small>CONNECTED • {connected}</small>
            <input
              value={name}
              onChange={(e) => N(e.target.value)}
              placeholder="Tool name"
            />
            <textarea value={args} onChange={(e) => A(e.target.value)} />
            <button
              onClick={() =>
                task(async () =>
                  D(
                    JSON.stringify(
                      await call("mcpCall", {
                        url: connected,
                        name,
                        args: JSON.parse(args),
                      }),
                      null,
                      2,
                    ),
                  ),
                )
              }
            >
              Request tool execution
            </button>
          </>
        )}
        <pre>{data}</pre>
        <Notice>{error}</Notice>
      </section>
    </>
  );
}
export function Github() {
  const [target, setTarget] = useState(""),
    [title, setTitle] = useState(""),
    [body, setBody] = useState("");
  const [text, T] = useState(""),
    { task, error, busy } = useTask();
  return (
    <>
      <Title tag="SOURCE CONTROL" title="GitHub">
        Local Git and authenticated GitHub CLI operations for your workspace.
      </Title>
      <div className="row">
        {["status", "history", "diff", "auth", "repos", "issues", "pulls"].map(
          (op) => (
            <button
              disabled={busy}
              key={op}
              onClick={() => task(async () => T(await call("git", op)))}
            >
              {op}
            </button>
          ),
        )}
      </div>
      <Notice>{error}</Notice>
      <pre>{text}</pre>
      <section className="card stack">
        <label>
          Repository (owner/name) or branch name
          <input value={target} onChange={(e) => setTarget(e.target.value)} />
        </label>
        <div className="row">
          {["browse", "clone", "branch", "switch"].map((op) => (
            <button
              key={op}
              disabled={busy}
              onClick={() =>
                task(async () => T(await call("repository", { op, target })))
              }
            >
              {op}
            </button>
          ))}
        </div>
        <label>
          Pull request title
          <input value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Describe the changes"
        />
        <button
          disabled={busy || !title}
          onClick={() =>
            task(async () =>
              T(await call("repository", { op: "pr", target, title, body })),
            )
          }
        >
          Create pull request against branch
        </button>
      </section>
    </>
  );
}
import { intents, type Intent } from "./router";
import { skillRecipes, skillText } from "./skills";
export function Routing({ state, refresh }: PanelProps) {
  const [intent, I] = useState<Intent>("General"),
    [p, P] = useState(state.rules.General || state.profiles[0]);
  const { task, error } = useTask();
  return (
    <section className="card stack">
      <h2>Model routing rules</h2>
      <p>
        A route previews its destination in the composer. Private routes only
        use loopback endpoints.
      </p>
      <label>
        Task category
        <select
          value={intent}
          onChange={(e) => {
            const v = e.target.value as Intent;
            I(v);
            P(state.rules[v] || state.profiles[0]);
          }}
        >
          {intents.map((i) => (
            <option key={i}>{i}</option>
          ))}
        </select>
      </label>
      <ModelFields profiles={state.profiles} value={p} onChange={P} />
      <button
        onClick={() =>
          task(async () => {
            await call("rule", { ...p, intent });
            await refresh();
          })
        }
      >
        Save routing rule
      </button>
      {Object.entries(state.rules).map(([name, v]) => (
        <small key={name}>
          {name}: {v.provider} / {v.model}
        </small>
      ))}
      <Notice>{error}</Notice>
    </section>
  );
}

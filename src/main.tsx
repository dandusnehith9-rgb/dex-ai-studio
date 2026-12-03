import React, { lazy, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { motion } from "framer-motion";
import {
  Hexagon,
  House,
  MessageSquarePlus,
  Search,
  Folder,
  Bot,
  Boxes,
  Columns2,
  Code2,
  Plug,
  Zap,
  BookOpen,
  Notebook,
  GitBranch as GitIcon,
  Settings,
  PanelLeft,
  ArrowUp,
  Paperclip,
} from "lucide-react";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import math from "remark-math";
import { route, intents, type Intent } from "./router";
import { Routing } from "./panels";
import { Button } from "./components/ui/button";
import { Projects } from "./projects";
import { Voice } from "./voice";
import { UpdateGate, UpdateSettings } from "./updates";
import { Onboarding } from "./onboarding";
import katex from "rehype-katex";
import "katex/dist/katex.min.css";
import { type Provider, type Chat, type Message, type State } from "./shared";
import { Arena, Models, MCP, Library, Github } from "./panels";
import { Title, Notice, call, ModelFields, useTask, useStream } from "./ui";
import "./style.css";
const Workspace = lazy(() => import("./workspace"));
const navigation = [
  ["Home", House],
  ["New Chat", MessageSquarePlus],
  ["Search", Search],
  ["Projects", Folder],
  ["Agents", Bot],
  ["AI Models", Boxes],
  ["Model Arena", Columns2],
  ["Coding Workspace", Code2],
  ["MCP Servers", Plug],
  ["Skills", Zap],
  ["Knowledge Base", BookOpen],
  ["Prompt Library", Notebook],
  ["GitHub", GitIcon],
  ["Settings", Settings],
] as const;
function App() {
  const [image, setImage] = useState<string>();
  const [routeIntent, setIntent] = useState<Intent | "Automatic">("Automatic"),
    [privateRoute, setPrivate] = useState(false);
  const [state, S] = useState<State>(),
    [page, P] = useState("Home"),
    [collapsed, C] = useState(false),
    [current, A] = useState(""),
    [messages, M] = useState<Message[]>([]),
    [prompt, Q] = useState(""),
    [context, X] = useState(""),
    [mode, O] = useState("Chat"),
    [pick, V] = useState<{ provider: Provider; model: string }>({
      provider: "Ollama",
      model: "",
    }),
    [search, H] = useState(""),
    [job, J] = useState(""),
    [rename, Y] = useState("");
  const { error, task, busy } = useTask(),
    live = useStream(job),
    log = useStream(job + ":log");
  async function refresh() {
    const data = await call<State>("state");
    S(data);
    return data;
  }
  useEffect(() => {
    void task(async () => {
      const data = await refresh();
      const preferred =
        data.profiles.find(
          (p) => p.provider === data.defaultProvider && p.model,
        ) || data.profiles.find((p) => p.model);
      if (preferred) V(preferred);
    });
  }, []);
  async function update() {
    await refresh();
  }
  function nav(page: string) {
    if (job) return;
    if (!window.dispatchEvent(new Event("dex-leave", { cancelable: true })))
      return;
    P(page);
    if (page === "New Chat" || page === "Agents") {
      A("");
      M([]);
      Q("");
      X("");
      setPrivate(false);
      setImage(undefined);
      O(page === "Agents" ? "Agent" : "Chat");
      const p = state?.profiles.find((p) => p.provider === pick.provider);
      if (p?.model) V(p);
    }
  }
  async function open(chat: Chat) {
    setImage(undefined);
    setPrivate(false);
    O("Chat");
    A(chat.id);
    V({ provider: chat.provider, model: chat.model });
    M(await call("messages", chat.id));
    Y(chat.title);
    Q("");
    X("");
    P("New Chat");
  }
  async function send() {
    const text = prompt.trim();
    if (!text || !pick.model.trim()) return;
    const id =
        current ||
        (await call<string>("create", { ...pick, title: text.slice(0, 90) })),
      job = crypto.randomUUID();
    A(id);
    Y(state?.chats.find((c) => c.id === id)?.title || text.slice(0, 90));
    J(job);
    Q("");
    M((old) => [...old, { role: "user", content: text }]);
    try {
      await call("generate", {
        private: privateRoute,
        image,
        ...pick,
        mode,
        chat: id,
        job,
        prompt: text,
        context,
      });
      X("");
    } finally {
      setImage(undefined);
      M(await call("messages", id));
      J("");
      await refresh();
    }
  }
  const panel = state && { state, refresh: update };
  return (
    <div className={"layout " + (collapsed ? "collapsed" : "")}>
      <nav>
        <div className="brand">
          <Hexagon />
          <span>
            DEX <b>Studio</b>
          </span>
        </div>
        <small>WORKBENCH</small>
        {navigation.map(([name, Icon]) => (
          <button
            title={name}
            className={page === name ? "selected" : ""}
            key={name}
            disabled={!!job}
            onClick={() => nav(name)}
          >
            <Icon size={17} />
            <span>{name}</span>
          </button>
        ))}
      </nav>
      <main>
        <div className="top">
          <button aria-label="Toggle sidebar" onClick={() => C(!collapsed)}>
            <PanelLeft size={16} />
          </button>
          <span>
            {state?.workspace?.split(/[\\/]/).pop() || "Personal workspace"}
          </span>
          <i />{" "}
          <span>{job ? "Generating" : pick.model || "No model selected"}</span>
        </div>
        <motion.article
          key={page}
          initial={{ opacity: 0.7, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <Notice>{error}</Notice>
          {!state ? (
            <p>Opening local database…</p>
          ) : (
            <>
              {page === "Home" && (
                <>
                  <Title tag="DEX / PERSONAL WORKSPACE" title="Your AI studio">
                    One workspace for conversations, code, models, and tools.
                  </Title>
                  <div className="hero">
                    <small>GET STARTED</small>
                    <h2>
                      {state.profiles.some((p) => p.model)
                        ? "Start a conversation"
                        : "Connect your first model"}
                    </h2>
                    <p>
                      Use a local runtime on your machine or connect a cloud
                      provider. You control where each prompt goes.
                    </p>
                    <div className="row">
                      <button
                        className="primary"
                        onClick={() =>
                          nav(
                            state.profiles.some((p) => p.model)
                              ? "New Chat"
                              : "AI Models",
                          )
                        }
                      >
                        {state.profiles.some((p) => p.model)
                          ? "New conversation"
                          : "Set up AI provider"}{" "}
                        →
                      </button>
                      <button
                        onClick={() =>
                          task(async () => {
                            await call("workspace");
                            await refresh();
                          })
                        }
                      >
                        Choose workspace
                      </button>
                      <button onClick={() => nav("Setup")}>Guided setup</button>
                    </div>
                  </div>
                  <div className="grid">
                    {[
                      ["Conversations", state.chats.length, "Search"],
                      [
                        "Configured providers",
                        state.profiles.filter((p) => p.model).length,
                        "AI Models",
                      ],
                      ["Library entries", state.notes.length, "Knowledge Base"],
                    ].map(([label, count, to]) => (
                      <button
                        className="metric"
                        key={label}
                        onClick={() => nav(String(to))}
                      >
                        <small>{label}</small>
                        <strong>{count}</strong>
                      </button>
                    ))}
                  </div>
                  <h2>Recent conversations</h2>
                  {!state.chats.length && (
                    <p>
                      Your saved chats will appear here after your first
                      message.
                    </p>
                  )}
                  {state.chats
                    .filter((c) => !c.archived)
                    .slice(0, 8)
                    .map((c) => (
                      <button
                        className="line"
                        key={c.id}
                        onClick={() => task(() => open(c))}
                      >
                        {c.title}
                        <small>
                          {c.provider} / {c.model}
                        </small>
                      </button>
                    ))}
                </>
              )}
              {(page === "New Chat" || page === "Agents") && (
                <>
                  <Title
                    tag={
                      mode === "Agent" ? "APPROVAL-GATED TOOLS" : "CONVERSATION"
                    }
                    title={
                      state.chats.find((c) => c.id === current)?.title ||
                      (mode === "Agent"
                        ? "Agent workspace"
                        : "New conversation")
                    }
                  />
                  <fieldset disabled={!!job} className="row controls">
                    <ModelFields
                      profiles={state.profiles}
                      value={pick}
                      onChange={(v) => {
                        V(v);
                        setPrivate(false);
                      }}
                    />
                    <label>
                      Mode
                      <select value={mode} onChange={(e) => O(e.target.value)}>
                        {[
                          "Chat",
                          "Assistant",
                          "Agent",
                          "Coding",
                          "Research",
                        ].map((m) => (
                          <option key={m}>{m}</option>
                        ))}
                      </select>
                    </label>
                  </fieldset>
                  {mode === "Research" && (
                    <button
                      disabled={!prompt.trim() || busy}
                      onClick={() =>
                        task(async () => {
                          const results = await call<
                            { title: string; source: string; url: string }[]
                          >("researchSources", prompt);
                          X(
                            results
                              .map(
                                (r, i) =>
                                  `[${i + 1}] ${r.title}. ${r.source}. ${r.url}`,
                              )
                              .join("\n"),
                          );
                        })
                      }
                    >
                      Search Crossref for citable sources
                    </button>
                  )}
                  <details>
                    <summary>
                      Route this prompt{privateRoute ? " · local only" : ""}
                    </summary>
                    <div className="row">
                      <select
                        value={routeIntent}
                        onChange={(e) =>
                          setIntent(e.target.value as Intent | "Automatic")
                        }
                      >
                        {["Automatic", ...intents].map((i) => (
                          <option key={i}>{i}</option>
                        ))}
                      </select>
                      <button
                        disabled={!!job}
                        onClick={() =>
                          task(async () => {
                            const p = route(
                              prompt,
                              routeIntent,
                              state.rules,
                              state.profiles,
                            );
                            V(p);
                            setPrivate(p.category === "Private");
                          })
                        }
                      >
                        Preview & select route
                      </button>
                    </div>
                  </details>
                  <div className="transcript">
                    {messages.map((m, i) => (
                      <section className="message" key={i}>
                        <small>{m.role === "user" ? "YOU" : "ASSISTANT"}</small>
                        <Markdown
                          remarkPlugins={[gfm, math]}
                          rehypePlugins={[
                            [
                              katex,
                              { trust: false, maxExpand: 500, maxSize: 20 },
                            ],
                          ]}
                        >
                          {m.content}
                        </Markdown>
                        {m.image && (
                          <img
                            src={m.image}
                            alt="Attached image"
                            style={{ maxHeight: 200 }}
                          />
                        )}
                        {!job && (
                          <div className="row">
                            <button
                              onClick={() =>
                                void navigator.clipboard.writeText(m.content)
                              }
                            >
                              Copy
                            </button>
                            <button
                              onClick={() =>
                                task(async () => {
                                  const id = await call<string>("branch", {
                                    id: current,
                                    count: m.role === "user" ? i : i + 1,
                                  });
                                  const data = await refresh();
                                  await open(
                                    data.chats.find((c) => c.id === id)!,
                                  );
                                  if (m.role === "user") Q(m.content);
                                })
                              }
                            >
                              {m.role === "user"
                                ? "Edit in new branch"
                                : "Branch here"}
                            </button>
                          </div>
                        )}
                      </section>
                    ))}
                    {job && (
                      <section className="message">
                        <small>STREAMING • {pick.model}</small>
                        <Markdown>{live}</Markdown>
                        <pre>{log}</pre>
                      </section>
                    )}
                  </div>
                  <div className="composer">
                    <textarea
                      aria-label="Message"
                      placeholder={`Message ${pick.model || "your model"}…`}
                      disabled={!!job}
                      value={prompt}
                      onChange={(e) => Q(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey && !busy) {
                          e.preventDefault();
                          void task(send);
                        }
                      }}
                    />
                    {context && (
                      <button onClick={() => X("")}>
                        Attached context: {context.length} characters ×
                      </button>
                    )}
                    <div className="row">
                      <button
                        title="Attach text file"
                        onClick={() =>
                          task(async () => {
                            const f = await call<{
                              title: string;
                              body: string;
                            } | null>("importText");
                            if (f) X(`${f.title}\n${f.body}`);
                          })
                        }
                      >
                        <Paperclip size={16} />
                      </button>
                      <small>
                        {pick.provider} /{" "}
                        {pick.model || "Enter a model ID above"}
                      </small>
                      {job ? (
                        <button onClick={() => void call("cancel", job)}>
                          Stop
                        </button>
                      ) : (
                        <button
                          disabled={!pick.model}
                          onClick={() =>
                            task(async () => {
                              if (image) setImage(undefined);
                              else setImage(await call("image", pick));
                            })
                          }
                        >
                          {image ? "Remove image" : "Image"}
                        </button>
                      )}
                      {job ? null : (
                        <Button
                          className="primary"
                          disabled={!prompt.trim() || !pick.model || busy}
                          onClick={() => task(send)}
                        >
                          Send <ArrowUp size={14} />
                        </Button>
                      )}
                    </div>
                  </div>
                  {current && !job && (
                    <Voice
                      text={
                        messages.filter((m) => m.role === "assistant").at(-1)
                          ?.content || ""
                      }
                      onText={Q}
                    />
                  )}
                  {!current && !job && <Voice text="" onText={Q} />}
                  {current && !job && (
                    <details>
                      <summary>Conversation actions</summary>
                      <div className="row">
                        <input
                          value={rename}
                          onChange={(e) => Y(e.target.value)}
                        />
                        {["rename", "pin", "archive", "delete", "export"].map(
                          (op) => (
                            <button
                              key={op}
                              onClick={() =>
                                task(async () => {
                                  if (op === "export")
                                    return call("export", current);
                                  await call("manage", {
                                    id: current,
                                    op,
                                    title: rename,
                                  });
                                  const data = await refresh();
                                  if (!data.chats.some((c) => c.id === current))
                                    nav("Home");
                                })
                              }
                            >
                              {op}
                            </button>
                          ),
                        )}
                      </div>
                    </details>
                  )}
                </>
              )}
              {page === "Search" && (
                <>
                  <Title tag="HISTORY" title="Find conversations" />
                  <button
                    onClick={() =>
                      task(async () => {
                        const id = await call<string | undefined>("importChat");
                        if (id) {
                          const data = await refresh();
                          await open(data.chats.find((c) => c.id === id)!);
                        }
                      })
                    }
                  >
                    Import conversation
                  </button>
                  <input
                    placeholder="Search by title or model"
                    value={search}
                    onChange={(e) => H(e.target.value)}
                  />
                  {state.chats
                    .filter((c) =>
                      (c.title + c.model)
                        .toLowerCase()
                        .includes(search.toLowerCase()),
                    )
                    .map((c) => (
                      <button
                        className="line"
                        key={c.id}
                        onClick={() => task(() => open(c))}
                      >
                        {c.pinned ? "★ " : ""}
                        {c.title}
                        <small>
                          {c.archived ? "Archived • " : ""}
                          {c.model}
                        </small>
                      </button>
                    ))}
                </>
              )}
              {page === "AI Models" && <Models {...panel!} />}
              {page === "Setup" && (
                <Onboarding
                  {...panel!}
                  finish={(p) => {
                    nav("New Chat");
                    V(p);
                  }}
                />
              )}
              {page === "Model Arena" && <Arena {...panel!} />}
              {page === "MCP Servers" && <MCP {...panel!} />}
              {page === "Projects" && (
                <Projects
                  {...panel!}
                  chat={(project) => {
                    nav("New Chat");
                    V(project);
                    X(
                      [
                        project.instructions,
                        ...state.notes
                          .filter((n) => project.entries.includes(n.id))
                          .map((n) => `[${n.title}]\n${n.body}`),
                      ]
                        .filter(Boolean)
                        .join("\n\n"),
                    );
                  }}
                />
              )}
              {["Skills", "Knowledge Base", "Prompt Library"].includes(
                page,
              ) && (
                <Library
                  key={page}
                  {...panel!}
                  kind={page}
                  attach={(s) => {
                    nav("New Chat");
                    X(s);
                  }}
                />
              )}
              {page === "Coding Workspace" && (
                <Suspense fallback={<p>Loading editor…</p>}>
                  <Workspace key={state.workspace} {...panel!} />
                </Suspense>
              )}
              {page === "GitHub" && <Github />}
              {page === "Settings" && (
                <>
                  <Title tag="PREFERENCES" title="Settings" />
                  <UpdateSettings />
                  <Routing {...panel!} />
                  <section className="card stack">
                    <h2>Workspace & storage</h2>
                    <p>{state.workspace || "No folder selected"}</p>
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
                    <button onClick={() => task(() => call("backup"))}>
                      Back up SQLite database
                    </button>
                    <p>
                      Backups contain conversation text. Provider keys remain
                      encrypted to your Windows user.
                    </p>
                  </section>
                </>
              )}
            </>
          )}
        </motion.article>
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <UpdateGate>
    <App />
  </UpdateGate>,
);

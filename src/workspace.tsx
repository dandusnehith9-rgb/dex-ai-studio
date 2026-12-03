import { useEffect, useRef, useState } from "react";
import * as monaco from "monaco-editor/editor/editor.api";
import Worker from "monaco-editor/editor/editor.worker?worker";
import "monaco-editor/languages/definitions/typescript/register";
import "monaco-editor/languages/definitions/python/register";
import "monaco-editor/languages/definitions/lua/register";
import "monaco-editor/languages/definitions/csharp/register";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import { Title, Notice, call, useTask, type PanelProps } from "./ui";
import type { FileEntry } from "./shared";
Object.assign(self, { MonacoEnvironment: { getWorker: () => new Worker() } });
function Console({ id }: { id: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const term = new Terminal({
        theme: { background: "#101016" },
        cursorBlink: true,
      }),
      fit = new FitAddon();
    term.loadAddon(fit);
    term.open(ref.current!);
    const resize = () => {
      if (!ref.current?.clientWidth) return;
      fit.fit();
      void call("termSize", { id, cols: term.cols, rows: term.rows });
    };
    const observer = new ResizeObserver(resize);
    observer.observe(ref.current!);
    const off = window.dex.listen((e) => {
      if (e.id === id) term.write(e.text);
    });
    term.onData((data) => void call("termInput", { id, data }));
    term.focus();
    return () => {
      observer.disconnect();
      off();
      term.dispose();
      void call("termClose", id);
    };
  }, [id]);
  return <div className="terminal" ref={ref} />;
}
type Tab = { file: string; original: string | null; content: string };
function Editor({ tab, change }: { tab: Tab; change: (text: string) => void }) {
  const container = useRef<HTMLDivElement>(null),
    handler = useRef(change);
  handler.current = change;
  useEffect(() => {
    const language: Record<string, string> = {
      ts: "typescript",
      tsx: "typescript",
      js: "typescript",
      py: "python",
      cs: "csharp",
      lua: "lua",
      luau: "lua",
    };
    const editor = monaco.editor.create(container.current!, {
      value: tab.content,
      language: language[tab.file.split(".").pop() || ""] || "plaintext",
      theme: "vs-dark",
      automaticLayout: true,
      minimap: { enabled: false },
    });
    const sub = editor.onDidChangeModelContent(() =>
      handler.current(editor.getValue()),
    );
    return () => {
      sub.dispose();
      const model = editor.getModel();
      editor.dispose();
      model?.dispose();
    };
  }, [tab.file]);
  return <div className="editor" ref={container} />;
}
export default function Workspace({ state, refresh }: PanelProps) {
  const [termIds, setTermIds] = useState<string[]>([]),
    [second, setSecond] = useState("");
  async function newTerminal(shell: string) {
    const id = await call<string | undefined>("terminal", shell);
    if (id) {
      setTermIds((old) => [...old, id]);
      S(id);
    }
  }
  const [query, setQuery] = useState(""),
    [hits, setHits] = useState<string[]>([]),
    [comparison, setComparison] = useState(false);
  const [dir, D] = useState(""),
    [files, F] = useState<FileEntry[]>([]),
    [tabs, T] = useState<Tab[]>([]),
    [active, A] = useState(""),
    [name, N] = useState(""),
    [terminal, S] = useState(""),
    { task, error } = useTask();
  const tab = tabs.find((t) => t.file === active);
  const dirty = tabs.some((t) => t.original !== t.content);
  useEffect(() => {
    if (!dirty) return;
    const leave = (event: Event) => {
      if (!window.confirm("Discard unsaved editor changes?"))
        event.preventDefault();
    };
    window.addEventListener("dex-leave", leave);
    window.addEventListener("beforeunload", leave);
    return () => {
      window.removeEventListener("dex-leave", leave);
      window.removeEventListener("beforeunload", leave);
    };
  }, [dirty]);
  async function openFile(file: string) {
    if (!tabs.some((t) => t.file === file)) {
      const content = await call<string>("read", file);
      T((old) => [...old, { file, original: content, content }]);
    }
    A(file);
  }
  async function browse(d: string) {
    F(await call("list", d));
    D(d);
  }
  useEffect(() => {
    if (state.workspace) void task(() => browse(""));
  }, [state.workspace]);
  function change(content: string) {
    T((old) => old.map((t) => (t.file === active ? { ...t, content } : t)));
  }
  return (
    <>
      <Title tag="DEVELOPMENT" title="Coding Workspace">
        {state.workspace || "Choose a folder to start editing."}
      </Title>
      <div className="row">
        <button
          onClick={() =>
            task(async () => {
              await call("workspace");
              await refresh();
            })
          }
        >
          Open folder
        </button>
        <button onClick={() => task(() => newTerminal("powershell.exe"))}>
          PowerShell
        </button>
        <button onClick={() => task(() => newTerminal("cmd.exe"))}>CMD</button>
        <button onClick={() => task(() => newTerminal("Git Bash"))}>
          Git Bash
        </button>
        {termIds.map((id, i) => (
          <button key={id} onClick={() => S(id)}>
            Terminal {i + 1}
          </button>
        ))}
        {terminal && (
          <button
            onClick={() => {
              setTermIds(termIds.filter((id) => id !== terminal));
              S(termIds.find((id) => id !== terminal) || "");
            }}
          >
            Close terminal
          </button>
        )}
      </div>
      <Notice>{error}</Notice>
      <div className="columns">
        <section className="card stack files">
          <input
            placeholder="Find file by path"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button
            onClick={() =>
              task(async () => setHits(await call("findFiles", query)))
            }
          >
            Find files
          </button>
          {hits.map((p) => (
            <button key={p} onClick={() => task(() => openFile(p))}>
              {p}
            </button>
          ))}
          <button
            onClick={() =>
              task(() => browse(dir.split("/").slice(0, -1).join("/")))
            }
          >
            ↑ /{dir}
          </button>
          {files.map((f) => (
            <button
              key={f.name}
              onClick={() =>
                task(async () => {
                  const p = [dir, f.name].filter(Boolean).join("/");
                  if (f.dir) return browse(p);
                  await openFile(p);
                })
              }
            >
              {f.dir ? "▸ " : ""}
              {f.name}
            </button>
          ))}
        </section>
        <section className="card stack">
          <div className="row">
            <input
              placeholder="New relative file path"
              value={name}
              onChange={(e) => N(e.target.value)}
            />
            <button
              onClick={() => {
                if (name && !tabs.some((t) => t.file === name)) {
                  T([...tabs, { file: name, original: null, content: "" }]);
                  A(name);
                  N("");
                }
              }}
            >
              New file
            </button>
          </div>
          <div className="row">
            {tabs.map((t) => (
              <button key={t.file} onClick={() => A(t.file)}>
                {t.file}
                {t.content !== t.original ? " •" : ""}
              </button>
            ))}
          </div>
          {tab && (
            <>
              <label>
                Second editor
                <select
                  value={second}
                  onChange={(e) => setSecond(e.target.value)}
                >
                  <option value="">Single editor</option>
                  {tabs
                    .filter((t) => t.file !== active)
                    .map((t) => (
                      <option key={t.file}>{t.file}</option>
                    ))}
                </select>
              </label>
              <div className={second && second !== active ? "grid" : ""}>
                <Editor tab={tab} change={change} />
                {second !== active && tabs.some((t) => t.file === second) && (
                  <Editor
                    tab={tabs.find((t) => t.file === second)!}
                    change={(content) =>
                      T((old) =>
                        old.map((t) =>
                          t.file === second ? { ...t, content } : t,
                        ),
                      )
                    }
                  />
                )}
              </div>
              <button onClick={() => setComparison(!comparison)}>
                {comparison ? "Hide" : "Review"} changes
              </button>
              {comparison && <Diff tab={tab} />}
              <div className="row">
                {(["rename", "delete"] as const).map((op) => (
                  <button
                    key={op}
                    disabled={
                      tab.original === null || (op === "rename" && !name)
                    }
                    onClick={() =>
                      task(async () => {
                        if (
                          !(await call("fileAction", {
                            file: tab.file,
                            op,
                            to: name || undefined,
                          }))
                        )
                          return;
                        if (op === "rename") {
                          T(
                            tabs.map((t) =>
                              t === tab ? { ...t, file: name } : t,
                            ),
                          );
                          A(name);
                          N("");
                        } else {
                          T(tabs.filter((t) => t !== tab));
                          A("");
                        }
                        await browse(dir);
                      })
                    }
                  >
                    {op === "rename" ? "Rename to path above" : "Recycle file"}
                  </button>
                ))}
              </div>
              <button
                onClick={() =>
                  task(async () => {
                    await call("write", tab);
                    T((old) =>
                      old.map((t) =>
                        t.file === tab.file
                          ? { ...t, original: tab.content }
                          : t,
                      ),
                    );
                    await browse(dir);
                  })
                }
              >
                Save file
              </button>
            </>
          )}
        </section>
      </div>
      {termIds.map((id) => (
        <div key={id} hidden={terminal !== id}>
          <Console id={id} />
        </div>
      ))}
    </>
  );
}
function Diff({ tab }: { tab: Tab }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const editor = monaco.editor.createDiffEditor(ref.current!, {
      theme: "vs-dark",
      automaticLayout: true,
      readOnly: true,
    });
    const original = monaco.editor.createModel(tab.original || ""),
      modified = monaco.editor.createModel(tab.content);
    editor.setModel({ original, modified });
    return () => {
      editor.dispose();
      original.dispose();
      modified.dispose();
    };
  }, [tab.original, tab.content]);
  return <div className="editor" ref={ref} />;
}

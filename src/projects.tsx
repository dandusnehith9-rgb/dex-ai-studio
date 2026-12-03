import { useState } from "react";
import {
  call,
  Title,
  ModelFields,
  Notice,
  useTask,
  type PanelProps,
} from "./ui";
import type { Project } from "./shared";
export function Projects({
  state,
  refresh,
  chat,
}: { chat: (p: Project) => void } & PanelProps) {
  const blank = (): Project => ({
    id: crypto.randomUUID(),
    name: "",
    instructions: "",
    folder: "",
    entries: [],
    provider: "Ollama",
    model: "",
  });
  const [p, P] = useState<Project>(
      () => state.projects.find((p) => p.id === state.projectId) || blank(),
    ),
    { task, error } = useTask();
  return (
    <>
      <Title tag="PROJECT MEMORY" title="Projects">
        Keep a folder, instructions, model preference and reference material
        together.
      </Title>
      <div className="columns">
        <section className="card stack">
          <button onClick={() => P(blank())}>New project</button>
          {state.projects.map((project) => (
            <button key={project.id} onClick={() => P(project)}>
              {project.name}
              {project.id === state.projectId ? " •" : ""}
            </button>
          ))}
        </section>
        <section className="card stack">
          <label>
            Project name
            <input
              value={p.name}
              onChange={(e) => P({ ...p, name: e.target.value })}
            />
          </label>
          <p>{p.folder || "Choose a folder when you first save."}</p>
          <label>
            Project instructions
            <textarea
              rows={4}
              value={p.instructions}
              onChange={(e) => P({ ...p, instructions: e.target.value })}
            />
          </label>
          <ModelFields
            profiles={state.profiles}
            value={p}
            onChange={(v) => P({ ...p, ...v })}
          />
          <h2>Attached context</h2>
          {state.notes
            .filter((n) =>
              ["Skills", "Knowledge Base", "Prompt Library"].includes(n.kind),
            )
            .map((n) => (
              <label className="row" key={n.id}>
                <input
                  type="checkbox"
                  checked={p.entries.includes(n.id)}
                  onChange={(e) =>
                    P({
                      ...p,
                      entries: e.target.checked
                        ? [...p.entries, n.id]
                        : p.entries.filter((id) => id !== n.id),
                    })
                  }
                />
                {n.title}
              </label>
            ))}
          <div className="row">
            <button
              onClick={() =>
                task(async () => {
                  await call("saveProject", p);
                  await refresh();
                  const data = await call<PanelProps["state"]>("state");
                  const saved = data.projects.find((v) => v.id === p.id);
                  if (saved) P(saved);
                })
              }
            >
              Save project
            </button>
            <button
              disabled={!p.folder}
              onClick={() =>
                task(async () => {
                  await call("activateProject", p.id);
                  await refresh();
                  chat(p);
                })
              }
            >
              Open project chat
            </button>
          </div>
          <Notice>{error}</Notice>
        </section>
      </div>
    </>
  );
}

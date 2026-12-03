import { useState, useRef, useEffect } from "react";
import { call, useTask, Notice } from "./ui";
export function Voice({
  text,
  onText,
}: {
  text: string;
  onText: (text: string) => void;
}) {
  const [models, M] = useState<{ listen: string[]; speak: string[] }>(),
    [listen, L] = useState(""),
    [speak, S] = useState(""),
    [recording, R] = useState(false),
    [clip, C] = useState<Blob>(),
    [output, O] = useState("");
  const recorder = useRef<MediaRecorder | null>(null),
    { task, busy, error } = useTask();
  useEffect(
    () => () => {
      const r = recorder.current;
      if (r) {
        r.onstop = null;
        if (r.state !== "inactive") r.stop();
        r.stream.getTracks().forEach((t) => t.stop());
      }
    },
    [],
  );
  async function record() {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    let r: MediaRecorder;
    try {
      r = new MediaRecorder(stream, { mimeType: "audio/webm" });
    } catch (e) {
      stream.getTracks().forEach((t) => t.stop());
      throw e;
    }
    recorder.current = r;
    const chunks: Blob[] = [];
    r.ondataavailable = (e) => chunks.push(e.data);
    const timer = setTimeout(() => {
      if (r.state !== "inactive") r.stop();
    }, 60000);
    r.onstop = () => {
      clearTimeout(timer);
      stream.getTracks().forEach((t) => t.stop());
      C(new Blob(chunks, { type: "audio/webm" }));
      R(false);
    };
    r.start();
    R(true);
  }
  return (
    <details>
      <summary>Voice tools · OpenAI</summary>
      <section className="card stack">
        <p>
          Discover available speech models on your configured OpenAI endpoint.
          Record up to 60 seconds. Transcription and playback send the selected
          recording or message to OpenAI.
        </p>
        <button
          disabled={busy}
          onClick={() =>
            task(async () => {
              const m = await call<{ listen: string[]; speak: string[] }>(
                "speechModels",
              );
              M(m);
              L(m.listen[0] || "");
              S(m.speak[0] || "");
            })
          }
        >
          Discover speech models
        </button>
        {models && (
          <>
            <label>
              Transcription
              <select value={listen} onChange={(e) => L(e.target.value)}>
                {models.listen.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
            <div className="row">
              <button
                disabled={!listen || busy}
                onClick={() =>
                  task(async () => {
                    if (recording) recorder.current?.stop();
                    else await record();
                  })
                }
              >
                {recording ? "Stop recording" : "Record microphone"}
              </button>
              <button
                disabled={!clip || busy || recording}
                onClick={() =>
                  task(async () => {
                    onText(
                      await call("transcribe", {
                        model: listen,
                        audio: new Uint8Array(await clip!.arrayBuffer()),
                      }),
                    );
                    C(undefined);
                  })
                }
              >
                Transcribe into composer
              </button>
            </div>
            <label>
              Speech synthesis
              <select value={speak} onChange={(e) => S(e.target.value)}>
                {models.speak.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
            <button
              disabled={!text || !speak || busy}
              onClick={() =>
                task(async () =>
                  O(await call("synthesize", { model: speak, text })),
                )
              }
            >
              Read latest reply
            </button>
            {output && <audio controls src={output} />}
          </>
        )}
        <Notice>{error}</Notice>
      </section>
    </details>
  );
}

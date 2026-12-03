import { endpoint } from "./guard";
import type { Profile } from "../src/shared";
import { discover } from "./providers";
export async function speechModels(p: Profile, key: string) {
  if (p.provider !== "OpenAI")
    throw Error("Speech uses the configured OpenAI provider.");
  const ids = await discover(p, key);
  return {
    listen: ids.filter(
      (id): id is string =>
        !!id &&
        /^(?:whisper-1|gpt-4o(?:-mini)?-transcribe)(?:-\d{4}-\d{2}-\d{2})?$/.test(
          id,
        ),
    ),
    speak: ids.filter(
      (id): id is string =>
        !!id &&
        /^(?:tts-1(?:-hd)?|gpt-4o-mini-tts)(?:-\d{4}-\d{2}-\d{2})?$/.test(id),
    ),
  };
}
export async function speech(
  p: Profile,
  key: string,
  id: string,
  input: { audio: Uint8Array<ArrayBuffer> } | { text: string },
) {
  const transcribe = "audio" in input;
  const models = await speechModels(p, key);
  if (!(transcribe ? models.listen : models.speak).includes(id))
    throw Error("Selected speech model was not advertised.");
  const headers: Record<string, string> = { Authorization: `Bearer ${key}` };
  let body: FormData | string;
  if (transcribe) {
    body = new FormData();
    body.append("model", id);
    body.append(
      "file",
      new Blob([input.audio], { type: "audio/webm" }),
      "recording.webm",
    );
  } else {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify({
      model: id,
      voice: "alloy",
      input: input.text,
      response_format: "mp3",
    });
  }
  const r = await fetch(
    `${endpoint(p.url)}/audio/${transcribe ? "transcriptions" : "speech"}`,
    {
      method: "POST",
      headers,
      body,
      redirect: "error",
      signal: AbortSignal.timeout(60000),
    },
  );
  if (!r.ok) throw Error(`Speech request: HTTP ${r.status}`);
  return transcribe
    ? String((await r.json()).text)
    : `data:audio/mpeg;base64,${Buffer.from(await r.arrayBuffer()).toString("base64")}`;
}

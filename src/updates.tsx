import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { UpdateState } from "./update-state";
import { call } from "./ui";

const UpdateContext = createContext<UpdateState | null>(null);
function Mark() {
  return (
    <svg
      aria-hidden="true"
      className="update-mark"
      width="62"
      height="62"
      viewBox="0 0 64 64"
      fill="none"
    >
      <path
        d="M32 5 55 18v28L32 59 9 46V18Z"
        stroke="#b097ff"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      <path
        d="m25 19 15 9v8l-15 9Z"
        stroke="#71a2ff"
        strokeWidth="3"
        strokeLinejoin="round"
      />
    </svg>
  );
}
export function UpdateGate({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<UpdateState>({
    phase: "checking",
    installed: "",
  });
  const [opened, open] = useState(false),
    [minimumElapsed, elapsed] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    let live = true,
      received = false;
    const off = window.dex.listen((e) => {
      if (e.id === "app:update") {
        received = true;
        setStatus(JSON.parse(e.text));
      }
    });
    void call<UpdateState>("updateState").then(
      (s) => {
        if (live && !received) setStatus(s);
      },
      () => {
        if (live)
          setStatus({
            phase: "offline",
            installed: "",
            message: "Update service unavailable.",
          });
      },
    );
    const timer = setTimeout(() => elapsed(true), 600);
    return () => {
      live = false;
      off();
      clearTimeout(timer);
    };
  }, []);
  useEffect(() => {
    if (minimumElapsed && status.phase !== "checking") open(true);
  }, [minimumElapsed, status.phase]);
  const working = ["downloading", "verifying", "installing"].includes(
    status.phase,
  );
  const percent = status.total
    ? Math.floor((100 * (status.received || 0)) / status.total)
    : 0;
  async function install() {
    if (!window.dispatchEvent(new Event("dex-leave", { cancelable: true })))
      return;
    setError("");
    try {
      await call("installUpdate");
    } catch (e) {
      setError(String(e));
    }
  }
  return (
    <UpdateContext.Provider value={status}>
      {opened && (
        <div className="studio-shell" inert={working}>
          {status.phase === "available" && (
            <div className="release-banner" role="status">
              <div>
                <strong>DEX AI STUDIOS {status.version} is available</strong>
                <span>
                  {error ||
                    status.message ||
                    "Install the update to restart with the latest version."}
                </span>
              </div>
              <button className="primary" onClick={() => void install()}>
                Install update
              </button>
            </div>
          )}
          {children}
        </div>
      )}
      {(!opened || working) && (
        <div className="update-screen" role="status" aria-live="polite">
          <Mark />
          <small>DEX AI STUDIOS</small>
          <h1>
            {!opened
              ? "Checking for updates"
              : status.phase === "downloading"
                ? `Downloading ${status.version}`
                : status.phase === "verifying"
                  ? "Verifying download"
                  : "Installing update"}
          </h1>
          <p>
            {!opened
              ? "Opening your workspace shortly."
              : status.phase === "installing"
                ? "DEX AI STUDIOS will restart automatically."
                : status.phase === "verifying"
                  ? "Checking the release checksum."
                  : `${percent}% · ${((status.received || 0) / 1048576).toFixed(1)} of ${((status.total || 0) / 1048576).toFixed(1)} MB`}
          </p>
          {status.phase === "downloading" && (
            <>
              <progress max={100} value={percent} />
              <button onClick={() => void call("cancelUpdate")}>
                Cancel download
              </button>
            </>
          )}
        </div>
      )}
    </UpdateContext.Provider>
  );
}
export function UpdateSettings() {
  const s = useContext(UpdateContext);
  if (!s) return null;
  const text =
    s.phase === "disabled"
      ? "Development or unpacked build. Install the Windows release to receive updates."
      : s.phase === "current"
        ? "You’re up to date."
        : s.phase === "checking"
          ? "Checking GitHub…"
          : s.message || `Version ${s.version} is available.`;
  return (
    <section className="card stack">
      <small>APPLICATION</small>
      <h2>DEX AI STUDIOS {s.installed}</h2>
      <p>{text}</p>
      {s.phase !== "disabled" && (
        <button
          disabled={s.phase === "checking"}
          onClick={() => void call("checkUpdates")}
        >
          Check for updates
        </button>
      )}
    </section>
  );
}

import { spawn } from "node:child_process";
import path from "node:path";

/** Execute one approved, non-interactive command; retain only the tail of each stream. */
export function workspaceCommand(
  command: string,
  cwd: string,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const system = path.join(process.env.SystemRoot || "C:\\Windows", "System32");
  const shell = path.join(
    system,
    "WindowsPowerShell",
    "v1.0",
    "powershell.exe",
  );
  const script =
    "[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)\n" +
    "$ErrorActionPreference = 'Stop'\n" +
    command +
    "\nexit $LASTEXITCODE";
  const child = spawn(
    shell,
    ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", script],
    {
      cwd,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  return new Promise<{
    exitCode: number | null;
    stdout: string;
    stderr: string;
    truncated: boolean;
  }>((resolve, reject) => {
    let stdout = "",
      stderr = "",
      truncated = false;
    function tail(previous: string, text: string) {
      const result = previous + text;
      if (result.length > 12000) truncated = true;
      return result.slice(-12000);
    }
    child.stdout.setEncoding("utf8").on("data", (text: string) => {
      stdout = tail(stdout, text);
    });
    child.stderr.setEncoding("utf8").on("data", (text: string) => {
      stderr = tail(stderr, text);
    });
    const limit = AbortSignal.any([signal, AbortSignal.timeout(60000)]);
    const stop = () => {
      if (!child.pid || child.exitCode !== null) return;
      const kill = spawn(
        path.join(system, "taskkill.exe"),
        ["/PID", String(child.pid), "/T", "/F"],
        { windowsHide: true, stdio: "ignore" },
      );
      kill.once("error", () => child.kill());
      kill.once("exit", (code) => {
        if (code) child.kill();
      });
    };
    limit.addEventListener("abort", stop, { once: true });
    child.once("error", reject);
    child.once("close", (exitCode) => {
      limit.removeEventListener("abort", stop);
      if (limit.aborted) reject(limit.reason);
      else resolve({ exitCode, stdout, stderr, truncated });
    });
  });
}

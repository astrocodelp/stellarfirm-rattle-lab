import { spawn } from "node:child_process";
import { realpath } from "node:fs/promises";
import path from "node:path";

export interface AnttRunOptions {
  /** The antt executable. Defaults to ANTT_BIN, then "antt". */
  bin?: string;
  /** Working directory for the child process. */
  cwd?: string;
  /** Extra environment variables. */
  env?: NodeJS.ProcessEnv;
  /** Kill the check after this long. Defaults to ANTT_TIMEOUT_MS or five minutes. */
  timeoutMs?: number;
  /** Maximum combined stdout/stderr retained in memory. */
  maxOutputBytes?: number;
}

export interface AnttResult {
  command: string[];
  exitCode: number | null;
  signal: NodeJS.Signals | null;
  stdout: string;
  stderr: string;
  durationMs: number;
  timedOut: boolean;
  truncated: boolean;
}

const DEFAULT_TIMEOUT_MS = 5 * 60 * 1000;
const DEFAULT_MAX_OUTPUT_BYTES = 10 * 1024 * 1024;

function timeoutFromEnv(): number {
  const value = Number(process.env.ANTT_TIMEOUT_MS);
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_TIMEOUT_MS;
}

/**
 * Run antt without a shell. Arguments are passed directly, so paths and theorem names
 * cannot be interpreted as shell syntax.
 */
export async function runAntt(
  args: string[],
  options: AnttRunOptions = {}
): Promise<AnttResult> {
  const bin = options.bin ?? process.env.ANTT_BIN ?? "antt";
  const cwd = options.cwd ?? process.cwd();
  const timeoutMs = options.timeoutMs ?? timeoutFromEnv();
  const maxOutputBytes = options.maxOutputBytes ?? DEFAULT_MAX_OUTPUT_BYTES;
  const command = [bin, ...args];
  const started = Date.now();

  return await new Promise<AnttResult>((resolve, reject) => {
    const child = spawn(bin, args, {
      cwd,
      env: { ...process.env, ...options.env },
      stdio: ["ignore", "pipe", "pipe"]
    });

    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let truncated = false;
    let settled = false;

    const append = (current: string, chunk: Buffer): string => {
      if (truncated) return current;
      const used = Buffer.byteLength(stdout) + Buffer.byteLength(stderr);
      const remaining = maxOutputBytes - used;
      if (remaining <= 0) {
        truncated = true;
        return current;
      }
      const text = chunk.toString("utf8");
      if (Buffer.byteLength(text) > remaining) {
        truncated = true;
        return current + text.slice(0, remaining);
      }
      return current + text;
    };

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs);

    child.stdout.on("data", (chunk: Buffer) => {
      stdout = append(stdout, chunk);
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr = append(stderr, chunk);
    });

    child.on("error", (error) => {
      clearTimeout(timer);
      if (settled) return;
      settled = true;
      reject(new Error(`Could not start ${bin}: ${error.message}`));
    });

    child.on("close", (exitCode, signal) => {
      clearTimeout(timer);
      if (settled) return;
      settled = true;
      resolve({
        command,
        exitCode,
        signal,
        stdout,
        stderr,
        durationMs: Date.now() - started,
        timedOut,
        truncated
      });
    });
  });
}

/**
 * Resolve a user-supplied path and keep it inside the configured workspace.
 * Existing symlinks are resolved before the check.
 */
export async function resolveWorkspacePath(
  workspaceRoot: string,
  requestedPath: string
): Promise<string> {
  const root = await realpath(workspaceRoot);
  const candidate = path.resolve(root, requestedPath);
  let resolved = candidate;
  try {
    resolved = await realpath(candidate);
  } catch {
    // Let antt report a missing path. The lexical check below still applies.
  }

  const relative = path.relative(root, resolved);
  const inside =
    relative === "" ||
    (relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));

  if (!inside) {
    throw new Error(`Path is outside the workspace: ${requestedPath}`);
  }
  return resolved;
}

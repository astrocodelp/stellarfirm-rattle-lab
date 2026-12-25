#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as z from "zod/v4";
import { resolveWorkspacePath, runAntt, type AnttResult } from "./antt.js";

const workspaceRoot = process.env.ANTT_WORKSPACE_ROOT ?? process.cwd();

function resultText(result: AnttResult): string {
  const status = [
    `exit: ${result.exitCode ?? "null"}`,
    result.signal ? `signal: ${result.signal}` : "",
    result.timedOut ? "timed out" : "",
    `${result.durationMs} ms`
  ]
    .filter(Boolean)
    .join(", ");

  const lines = [`$ ${result.command.join(" ")}`, status];
  if (result.stdout.trim()) lines.push("", result.stdout.trimEnd());
  if (result.stderr.trim()) lines.push("", result.stderr.trimEnd());
  if (result.truncated) lines.push("", "[output truncated]");
  return lines.join("\n");
}

function toolResult(result: AnttResult) {
  return {
    content: [{ type: "text" as const, text: resultText(result) }],
    isError: result.timedOut || result.exitCode !== 0
  };
}

function errorResult(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return {
    content: [{ type: "text" as const, text: message }],
    isError: true
  };
}

async function runAtPath(
  requestedPath: string,
  argsFor: (resolvedPath: string) => string[]
) {
  try {
    const resolved = await resolveWorkspacePath(workspaceRoot, requestedPath);
    const result = await runAntt(argsFor(resolved), { cwd: workspaceRoot });
    return toolResult(result);
  } catch (error) {
    return errorResult(error);
  }
}

const pathSchema = z
  .string()
  .default(".")
  .describe("File or directory inside ANTT_WORKSPACE_ROOT");

const noCacheSchema = z
  .boolean()
  .default(false)
  .describe("Pass --no-cache so every declaration is checked in this run");

export function createServer(): McpServer {
  const server = new McpServer({ name: "antt-mcp", version: "0.1.0" });

  server.registerTool(
    "antt_version",
    {
      title: "AnTT version",
      description: "Show the antt executable version and its build identity.",
      inputSchema: z.object({})
    },
    async () => {
      try {
        return toolResult(await runAntt(["--version"], { cwd: workspaceRoot }));
      } catch (error) {
        return errorResult(error);
      }
    }
  );

  server.registerTool(
    "antt_check",
    {
      title: "Check AnTT",
      description:
        "Check an AnTT file or project. Returns the checker's diagnostics and exit status.",
      inputSchema: z.object({
        path: pathSchema,
        allowHoles: z
          .boolean()
          .default(false)
          .describe("Allow named holes while developing a proof"),
        noCache: noCacheSchema,
        stepLimit: z
          .number()
          .int()
          .positive()
          .optional()
          .describe("Per-declaration step limit, for example 50000000"),
        memoryLimit: z
          .string()
          .optional()
          .describe("Value memory limit, for example 8GiB"),
        jobs: z.number().int().positive().optional().describe("Parallel checking jobs")
      })
    },
    async ({ path: requestedPath, allowHoles, noCache, stepLimit, memoryLimit, jobs }) =>
      runAtPath(requestedPath, (resolved) => {
        const args = ["check"];
        if (allowHoles) args.push("--allow-holes");
        if (noCache) args.push("--no-cache");
        if (stepLimit !== undefined) args.push("--step-limit", String(stepLimit));
        if (memoryLimit !== undefined) args.push("--memory-limit", memoryLimit);
        if (jobs !== undefined) args.push("-j", String(jobs));
        args.push(resolved);
        return args;
      })
  );

  server.registerTool(
    "antt_info",
    {
      title: "AnTT goal or type at a position",
      description:
        "Show the goal of a hole, the type of a name, or the definition at a 1-based line and column.",
      inputSchema: z.object({
        path: pathSchema,
        line: z.number().int().positive(),
        column: z.number().int().positive(),
        noCache: noCacheSchema
      })
    },
    async ({ path: requestedPath, line, column, noCache }) =>
      runAtPath(requestedPath, (resolved) => [
        "info",
        ...(noCache ? ["--no-cache"] : []),
        `${resolved}:${line}:${column}`
      ])
  );

  server.registerTool(
    "antt_type",
    {
      title: "AnTT type",
      description: "Show the type of a name in an AnTT file, including imported names.",
      inputSchema: z.object({
        path: pathSchema,
        name: z.string().min(1).describe("A name such as std.List.length-append"),
        noCache: noCacheSchema
      })
    },
    async ({ path: requestedPath, name, noCache }) =>
      runAtPath(requestedPath, (resolved) => [
        "type",
        ...(noCache ? ["--no-cache"] : []),
        resolved,
        name
      ])
  );

  server.registerTool(
    "antt_nf",
    {
      title: "AnTT normal form",
      description: "Evaluate a definition in an AnTT file and print its normal form.",
      inputSchema: z.object({
        path: pathSchema,
        name: z.string().min(1),
        noCache: noCacheSchema
      })
    },
    async ({ path: requestedPath, name, noCache }) =>
      runAtPath(requestedPath, (resolved) => [
        "nf",
        ...(noCache ? ["--no-cache"] : []),
        resolved,
        name
      ])
  );

  server.registerTool(
    "antt_fmt",
    {
      title: "Format AnTT",
      description:
        "Check or apply AnTT formatting. Defaults to check-only so a tool call never rewrites a file.",
      inputSchema: z.object({
        path: pathSchema,
        check: z
          .boolean()
          .default(true)
          .describe("true checks formatting; false rewrites the file")
      })
    },
    async ({ path: requestedPath, check }) =>
      runAtPath(requestedPath, (resolved) => [
        "fmt",
        ...(check ? ["--check"] : []),
        resolved
      ])
  );

  return server;
}

// npm installs the bin as a symlink, so compare real paths.
function isEntryPoint(): boolean {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isEntryPoint()) {
  void serveStdio(createServer);
  console.error(
    `antt-mcp running on stdio (workspace: ${workspaceRoot}, antt: ${
      process.env.ANTT_BIN ?? "antt"
    })`
  );
}

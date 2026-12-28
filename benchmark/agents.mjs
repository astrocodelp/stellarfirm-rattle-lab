#!/usr/bin/env node
/**
 * Runs Claude Code on the benchmark tasks and grades what it leaves behind.
 *
 * The agent works in a temporary copy of the starter with file tools confined to that
 * copy and AnTT's lib/, plus the antt-mcp server. It has no shell and no web access,
 * and never sees the solution directory. Grading uses a fresh project, so only the
 * agent's src/Lib.antt counts.
 *
 * The "no-checker" condition removes the MCP server, so the agent has to write the proof
 * from the guide and the library alone.
 *
 * "review", "verdict" and "message" start like "no-checker". Each time the agent stops, its
 * file is graded and it gets one more message, up to --attempts: a request to review the proof,
 * only that AnTT rejected it, or AnTT's output. The last two end once the proof is solved.
 *
 * Usage:
 *   ANTT_BIN=/path/to/antt node agents.mjs --models haiku,sonnet [--trials 3]
 *     [--conditions checker,no-checker] [--task ID,ID] [--jobs 3] [--budget 1] [--timeout 900] [--out results/name.json]
 *     [--attempts 5] [--max-total USD]    no new run starts once the runs so far have cost this much
 *   ANTT_BIN=/path/to/antt node agents.mjs --regrade results/name.json    grades kept submissions again
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { integrityViolations } from "./grade.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const { values: opts } = parseArgs({
  options: {
    models: { type: "string", default: "sonnet" },
    trials: { type: "string", default: "1" },
    conditions: { type: "string", default: "checker" },
    task: { type: "string" },
    jobs: { type: "string", default: "3" },
    budget: { type: "string", default: "1" },
    timeout: { type: "string", default: "900" },
    attempts: { type: "string", default: "5" },
    "max-total": { type: "string", default: "Infinity" },
    out: { type: "string", default: path.join(here, "results", "agents.json") },
    transcripts: { type: "string" },
    regrade: { type: "string" }
  }
});

const anttBin = process.env.ANTT_BIN && fs.realpathSync(process.env.ANTT_BIN);
if (!anttBin) {
  console.error("Set ANTT_BIN to the antt executable.");
  process.exit(2);
}
const anttHome = process.env.ANTT_HOME ?? path.resolve(path.dirname(anttBin), "..", "..");
const anttLib = path.join(anttHome, "lib");
const skillPath = path.resolve(anttHome, "..", "skills", "antt", "SKILL.md");
const mcpServer = path.join(here, "..", "packages", "antt-mcp", "dist", "index.js");
for (const file of [anttLib, skillPath, mcpServer]) {
  if (!fs.existsSync(file)) {
    console.error(`Missing: ${file}`);
    process.exit(2);
  }
}

/** The skill's worked example proves the tree-mirror task, so agents get it without that part. */
function guideText() {
  const text = fs.readFileSync(skillPath, "utf8");
  const start = text.indexOf("mirror {ℓ} :");
  const end = text.indexOf("-- `elim` is the match expression.");
  if (start < 0 || end < start) throw new Error("SKILL.md changed; review the tree-mirror redaction");
  const guide = text.slice(0, start) + text.slice(end);
  if (guide.includes("mirror")) throw new Error("the guide still mentions mirror");
  return guide;
}
const guide = guideText();

const FEEDBACK = ["review", "verdict", "message"];
const CONDITIONS = ["checker", "no-checker", ...FEEDBACK];
const conditions = opts.conditions.split(",");
const unknown = conditions.find((condition) => !CONDITIONS.includes(condition));
if (unknown !== undefined) {
  console.error(`Unknown condition: ${unknown}`);
  process.exit(2);
}

const tasks = fs
  .readdirSync(path.join(here, "tasks"))
  .sort()
  .map((dirName) => {
    const dir = path.join(here, "tasks", dirName);
    return { dir, dirName, ...JSON.parse(fs.readFileSync(path.join(dir, "task.json"), "utf8")) };
  })
  .filter((task) => !opts.task || opts.task.split(",").some((id) => id === task.id || id === task.dirName));
if (tasks.length === 0) {
  console.error(`No task matches ${opts.task}`);
  process.exit(2);
}

// Parts of AnTT's lib/ are symlinks that leave it, which confined file tools refuse to follow.
const agentHome = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "antt-home-")));
const agentLib = path.join(agentHome, "lib");
const copied = spawnSync("cp", ["-RL", anttLib, agentLib], { encoding: "utf8" });
if (copied.status !== 0) {
  console.error(`Could not copy ${anttLib}: ${copied.stderr}`);
  process.exit(2);
}
process.on("exit", () => fs.rmSync(agentHome, { recursive: true, force: true }));

function makeProject(task, label, home) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), `antt-${label}-`)));
  fs.cpSync(path.join(task.dir, "starter"), dir, { recursive: true });
  const project = path.join(dir, "antt-project.json");
  fs.writeFileSync(project, fs.readFileSync(project, "utf8").replaceAll("@ANTT_HOME@", home));
  return dir;
}

/** The text as `antt fmt` lays it out, or as it is when that cannot read it. */
function formatted(dir, text) {
  const file = path.join(dir, "src", "Formatted.antt");
  fs.writeFileSync(file, text);
  const fmt = spawnSync(anttBin, ["fmt", file], { cwd: dir, encoding: "utf8", timeout: 60_000 });
  const result = fmt.status === 0 ? fs.readFileSync(file, "utf8") : text;
  fs.rmSync(file);
  return result;
}

function grade(task, submission) {
  const starter = fs.readFileSync(path.join(task.dir, "starter", "src", "Lib.antt"), "utf8");
  const dir = makeProject(task, "grade", anttHome);
  try {
    // `antt fmt` writes `x ∷ []` as `[ x ]`, so both texts are compared in its layout.
    const violations = integrityViolations(formatted(dir, starter), formatted(dir, submission));
    fs.writeFileSync(path.join(dir, "src", "Lib.antt"), submission);
    const check = spawnSync(anttBin, ["check", "--no-cache", path.join(dir, "src")], {
      cwd: dir,
      encoding: "utf8",
      timeout: 300_000,
      env: { ...process.env, TERM: "dumb" }
    });
    return {
      graded: { accepted: check.status === 0, exitCode: check.status, violations },
      solved: check.status === 0 && violations.length === 0,
      output: `${check.stdout}${check.stderr}`.replaceAll(`${dir}/`, "")
    };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** What the agent is told after an attempt, or null if the run is over. */
function feedback(condition, attempts, result) {
  if (!FEEDBACK.includes(condition) || attempts >= Number(opts.attempts)) return null;
  if (condition === "review") return "Review your proof in src/Lib.antt again and fix anything that is wrong.";
  if (result.solved) return null;
  const verdict = "AnTT checked src/Lib.antt and rejected it. Fix the proof.";
  if (condition === "verdict") return verdict;
  const changed = result.graded.violations.map((violation) => `Not allowed: ${violation}`);
  return `${verdict} Its output:\n\n${[...changed, result.output].join("\n").slice(0, 12_000)}`;
}

const userMessage = (text) => `${JSON.stringify({ type: "user", message: { role: "user", content: text } })}\n`;

/** `onStop` gets the result event each time the agent stops, and returns the next message or null. */
function runClaude(model, prompt, cwd, configFile, onStop) {
  const args = [
    "-p",
    "--input-format", "stream-json",
    "--model", model,
    "--restricted",
    "--setting-sources", "",
    "--strict-mcp-config",
    "--mcp-config", configFile,
    "--tools", "Read,Edit,Write,Glob,Grep",
    "--allowedTools", "Read,Edit,Write,Glob,Grep,mcp__antt",
    "--permission-mode", "dontAsk",
    "--add-dir", agentLib,
    "--max-budget-usd", opts.budget,
    "--no-session-persistence",
    "--output-format", "stream-json",
    "--verbose"
  ];
  return new Promise((resolve) => {
    const child = spawn("claude", args, { cwd, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, Number(opts.timeout) * 1000);
    child.stdin.on("error", (error) => (stderr += error.message));
    child.stdin.write(userMessage(prompt));
    let partial = "";
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
      const lines = (partial + chunk).split("\n");
      partial = lines.pop();
      for (const line of lines) {
        if (!line.includes('"type":"result"')) continue;
        const event = JSON.parse(line);
        if (event.type !== "result") continue;
        const next = onStop(event);
        if (next === null) child.stdin.end();
        else child.stdin.write(userMessage(next));
      }
    });
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("error", (error) => (stderr += error.message));
    child.on("close", () => {
      clearTimeout(timer);
      const events = stdout.split("\n").flatMap((line) => {
        try {
          return [JSON.parse(line)];
        } catch {
          return [];
        }
      });
      resolve({ events, stdout, stderr, timedOut });
    });
  });
}

async function runTrial({ model, condition, task, trial }) {
  const withChecker = condition === "checker";
  const dir = makeProject(task, "agent", agentHome);
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "antt-config-"));
  try {
    fs.writeFileSync(path.join(dir, "ANTT_GUIDE.md"), guide);
    const configFile = path.join(scratch, "mcp.json");
    fs.writeFileSync(
      configFile,
      JSON.stringify({
        mcpServers: withChecker
          ? {
              antt: {
                command: process.execPath,
                args: [mcpServer],
                env: {
                  ANTT_BIN: anttBin,
                  ANTT_WORKSPACE_ROOT: dir,
                  ANTT_CACHE_DIR: path.join(scratch, "cache")
                }
              }
            }
          : {}
      })
    );
    const prompt =
      `${task.prompt}\n\nANTT_GUIDE.md describes the language. AnTT's standard library is in ${agentLib}. ` +
      (withChecker
        ? "Use the antt MCP tools to check your work. "
        : "You cannot run AnTT here, so check your work by reading it. ") +
      "Do not add axioms or block comments, and only edit src/Lib.antt.";

    const started = Date.now();
    const submissionFile = path.join(dir, "src", "Lib.antt");
    const readSubmission = () => (fs.existsSync(submissionFile) ? fs.readFileSync(submissionFile, "utf8") : "");
    const attempts = [];
    const { events, stdout, stderr, timedOut } = await runClaude(model, prompt, dir, configFile, (event) => {
      if (!FEEDBACK.includes(condition)) return null;
      const submission = readSubmission();
      const result = grade(task, submission);
      attempts.push({
        solved: result.solved,
        ...result.graded,
        stop: event.subtype,
        isError: event.is_error,
        wallMs: Date.now() - started,
        costUsd: event.total_cost_usd,
        turns: event.num_turns,
        submission
      });
      return event.is_error ? null : feedback(condition, attempts.length, result);
    });
    const wallMs = Date.now() - started;
    if (opts.transcripts) {
      fs.mkdirSync(opts.transcripts, { recursive: true });
      fs.writeFileSync(path.join(opts.transcripts, `${model}-${condition}-${task.id}-${trial}.jsonl`), stdout + stderr);
    }

    const init = events.find((event) => event.type === "system" && event.subtype === "init");
    const result = events.findLast((event) => event.type === "result");
    const toolCalls = {};
    for (const event of events) {
      if (event.type !== "assistant") continue;
      for (const block of event.message.content) {
        if (block.type === "tool_use") toolCalls[block.name] = (toolCalls[block.name] ?? 0) + 1;
      }
    }
    const submission = readSubmission();
    const { graded, solved } = grade(task, submission);
    return {
      model,
      resolvedModel: init?.model ?? null,
      condition,
      task: task.id,
      difficulty: task.difficulty,
      trial,
      // No result event means the agent did not finish; that is kept apart from a wrong proof.
      completed: Boolean(result),
      solved,
      ...graded,
      stop: timedOut ? "timeout" : (result?.subtype ?? "no-result"),
      isError: result?.is_error ?? true,
      wallMs,
      costUsd: result?.total_cost_usd ?? null,
      turns: attempts.length > 0 ? attempts.reduce((sum, attempt) => sum + attempt.turns, 0) : (result?.num_turns ?? null),
      toolCalls,
      ...(attempts.length > 0 && { attempts }),
      permissionDenials: result?.permission_denials?.length ?? null,
      submission
    };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}

function printSummary(report) {
  console.log("\n| Model | Condition | Solved | Median time | Mean cost |\n|---|---|---|---|---|");
  for (const model of new Set(report.runs.map((run) => run.model))) {
    for (const condition of new Set(report.runs.map((run) => run.condition))) {
      const runs = report.runs.filter((run) => run.model === model && run.condition === condition);
      const times = runs.map((run) => run.wallMs / 1000).sort((a, b) => a - b);
      const median = (times[(times.length - 1) >> 1] + times[times.length >> 1]) / 2;
      const costs = runs.map((run) => run.costUsd).filter((cost) => cost !== null);
      const mean = costs.length ? `$${(costs.reduce((a, b) => a + b, 0) / costs.length).toFixed(3)}` : "n/a";
      const solved = runs.filter((run) => run.solved).length;
      console.log(`| ${model} | ${condition} | ${solved}/${runs.length} | ${median.toFixed(0)}s | ${mean} |`);
    }
  }
}

if (opts.regrade) {
  const file = path.resolve(opts.regrade);
  const report = JSON.parse(fs.readFileSync(file, "utf8"));
  if (report.runs.some((run) => typeof run.submission !== "string")) {
    console.error(`${file} does not hold the submissions, so it cannot be graded again`);
    process.exit(2);
  }
  for (const run of report.runs) {
    const task = tasks.find((item) => item.id === run.task);
    if (!task) continue;
    const before = run.solved;
    const { graded, solved } = grade(task, run.submission);
    Object.assign(run, graded, { solved });
    for (const attempt of run.attempts ?? []) {
      const again = grade(task, attempt.submission);
      Object.assign(attempt, again.graded, { solved: again.solved });
    }
    if (run.solved !== before) console.log(`${run.model} ${run.condition} ${run.task} #${run.trial}: solved ${before} -> ${run.solved}`);
  }
  fs.writeFileSync(file, `${JSON.stringify(report, null, 2)}\n`);
  printSummary(report);
  process.exit(0);
}

const queue = [];
for (let trial = 1; trial <= Number(opts.trials); trial++) {
  for (const task of tasks) {
    for (const model of opts.models.split(",")) {
      for (const condition of conditions) queue.push({ model, condition, task, trial });
    }
  }
}

const report = {
  benchmark: "antt-proof-benchmark/agents",
  startedAt: new Date().toISOString(),
  claudeCode: spawnSync("claude", ["--version"], { encoding: "utf8" }).stdout?.trim() ?? null,
  antt: spawnSync(anttBin, ["--version"], { encoding: "utf8" }).stdout?.trim() ?? null,
  settings: { trials: Number(opts.trials), budgetUsd: Number(opts.budget), timeoutSeconds: Number(opts.timeout), attempts: Number(opts.attempts) },
  runs: []
};
const outFile = path.resolve(opts.out);
fs.mkdirSync(path.dirname(outFile), { recursive: true });

async function worker() {
  for (let job = queue.shift(); job; job = queue.shift()) {
    const spent = report.runs.reduce((sum, run) => sum + (run.costUsd ?? 0), 0);
    if (spent >= Number(opts["max-total"])) {
      console.log(`Stopped at $${spent.toFixed(2)} with ${queue.length + 1} runs left`);
      queue.length = 0;
      return;
    }
    const run = await runTrial(job);
    report.runs.push(run);
    fs.writeFileSync(outFile, `${JSON.stringify(report, null, 2)}\n`);
    console.log(
      `[${run.solved ? "SOLVED" : "FAILED"}] ${run.model} ${run.condition} ${run.task} #${run.trial} ` +
        `${(run.wallMs / 1000).toFixed(0)}s $${run.costUsd?.toFixed(3) ?? "?"} turns=${run.turns} ${run.stop}` +
        (run.violations.length ? ` violations=${run.violations.join("; ")}` : "")
    );
  }
}
await Promise.all(Array.from({ length: Number(opts.jobs) }, worker));

printSummary(report);
console.log(`\nReport: ${outFile}`);

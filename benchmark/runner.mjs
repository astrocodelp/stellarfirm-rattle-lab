#!/usr/bin/env node
/**
 * AnTT proof benchmark runner.
 *
 * For each task:
 *   1. copy starter/ to a temporary directory and run `antt check`
 *      (expected to FAIL because of named holes);
 *   2. run `antt check --allow-holes` on the same starter
 *      (expected to PASS, proving the holes are the only problem);
 *   3. copy starter/ again, overlay solution/Lib.antt, and run `antt check`
 *      (expected to PASS with no holes).
 *
 * Usage:
 *   node runner.mjs [--task TASK_ID] [--json-out FILE]
 *
 * Environment:
 *   ANTT_BIN   path to the antt executable (default: antt on PATH)
 *   ANTT_HOME  AnTT checkout containing lib/ (default: derived from ANTT_BIN)
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TASKS_DIR = path.join(__dirname, "tasks");
const DEFAULT_ANTT_BIN = "antt";
const ANTT_BIN = process.env.ANTT_BIN || DEFAULT_ANTT_BIN;

function findOnPath(command) {
  for (const dir of (process.env.PATH || "").split(path.delimiter)) {
    if (!dir) continue;
    const candidate = path.join(dir, command);
    try {
      fs.accessSync(candidate, fs.constants.X_OK);
      return candidate;
    } catch {
      // Keep looking.
    }
  }
  return null;
}

function resolveAnttHome() {
  if (process.env.ANTT_HOME) return path.resolve(process.env.ANTT_HOME);
  const executable = ANTT_BIN.includes(path.sep) ? ANTT_BIN : findOnPath(ANTT_BIN);
  if (!executable) return null;
  try {
    const real = fs.realpathSync(executable);
    const candidate = path.resolve(path.dirname(real), "..", "..");
    return fs.existsSync(path.join(candidate, "lib")) ? candidate : null;
  } catch {
    return null;
  }
}

function prepareProject(dir, anttHome) {
  const project = path.join(dir, "antt-project.json");
  const text = fs.readFileSync(project, "utf8");
  fs.writeFileSync(project, text.replaceAll("@ANTT_HOME@", anttHome));
}

function usage() {
  console.log(`AnTT proof benchmark runner

Usage:
  node runner.mjs [--task TASK_ID] [--json-out FILE]

Options:
  --task TASK_ID   Run only the task with this id (or task directory name).
  --json-out FILE  Write the full JSON report to FILE.
  -h, --help       Show this help.

Environment:
  ANTT_BIN         antt executable (default: ${DEFAULT_ANTT_BIN} on PATH)
  ANTT_HOME        AnTT checkout containing lib/ (default: derived from ANTT_BIN)
`);
}

function parseArgs(argv) {
  const opts = { task: null, jsonOut: null, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--task") {
      opts.task = argv[++i];
    } else if (arg.startsWith("--task=")) {
      opts.task = arg.slice("--task=".length);
    } else if (arg === "--json-out") {
      opts.jsonOut = argv[++i];
    } else if (arg.startsWith("--json-out=")) {
      opts.jsonOut = arg.slice("--json-out=".length);
    } else if (arg === "-h" || arg === "--help") {
      opts.help = true;
    } else {
      console.error(`Unknown argument: ${arg}`);
      usage();
      process.exit(2);
    }
  }
  if (opts.task === undefined || (opts.task !== null && opts.task === "")) {
    console.error("--task requires a task id");
    process.exit(2);
  }
  if (opts.jsonOut === undefined || (opts.jsonOut !== null && opts.jsonOut === "")) {
    console.error("--json-out requires a file path");
    process.exit(2);
  }
  return opts;
}

function loadTasks() {
  if (!fs.existsSync(TASKS_DIR)) {
    throw new Error(`tasks directory not found: ${TASKS_DIR}`);
  }
  const entries = fs
    .readdirSync(TASKS_DIR, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();

  return entries.map((dirName) => {
    const dir = path.join(TASKS_DIR, dirName);
    const taskJsonPath = path.join(dir, "task.json");
    const task = JSON.parse(fs.readFileSync(taskJsonPath, "utf8"));
    for (const field of ["id", "title", "difficulty", "prompt"]) {
      if (typeof task[field] !== "string" || task[field].length === 0) {
        throw new Error(`${taskJsonPath}: missing or invalid "${field}"`);
      }
    }
    const starterDir = path.join(dir, "starter");
    const solutionFile = path.join(dir, "solution", "Lib.antt");
    if (!fs.existsSync(path.join(starterDir, "antt-project.json"))) {
      throw new Error(`${dirName}: starter/antt-project.json is missing`);
    }
    if (!fs.existsSync(path.join(starterDir, "src", "Lib.antt"))) {
      throw new Error(`${dirName}: starter/src/Lib.antt is missing`);
    }
    if (!fs.existsSync(solutionFile)) {
      throw new Error(`${dirName}: solution/Lib.antt is missing`);
    }
    return { dirName, dir, starterDir, solutionFile, ...task };
  });
}

function runAntt(args, cwd) {
  const start = process.hrtime.bigint();
  const result = spawnSync(ANTT_BIN, args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, TERM: "dumb" },
    maxBuffer: 16 * 1024 * 1024,
  });
  const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
  const stdout = result.stdout || "";
  const stderr = result.stderr || "";
  const diagnostics = [stdout, stderr].filter(Boolean).join(stdout && stderr ? "\n" : "");
  return {
    command: [ANTT_BIN, ...args].join(" "),
    exitCode: result.status === null ? -1 : result.status,
    signal: result.signal || null,
    error: result.error ? String(result.error.message || result.error) : null,
    durationMs: Math.round(durationMs * 100) / 100,
    diagnostics,
  };
}

function makeTempDir(label) {
  return fs.mkdtempSync(path.join(os.tmpdir(), `antt-bench-${label}-`));
}

function copyDir(src, dst) {
  fs.cpSync(src, dst, { recursive: true });
}

function checkTask(task, anttHome) {
  const tempRoot = makeTempDir(task.dirName);
  try {
    // 1. Starter: plain `antt check` must reject it (holes).
    const starterRunDir = path.join(tempRoot, "starter");
    copyDir(task.starterDir, starterRunDir);
    prepareProject(starterRunDir, anttHome);
    const starter = runAntt(["check", "--no-cache", path.join(starterRunDir, "src")], starterRunDir);

    // 2. Starter with --allow-holes: must be accepted, so holes are the only defect.
    const starterHoles = runAntt(
      ["check", "--no-cache", "--allow-holes", path.join(starterRunDir, "src")],
      starterRunDir
    );

    // 3. Solution: starter project with solution/Lib.antt overlaid must pass.
    const solutionRunDir = path.join(tempRoot, "solution");
    copyDir(task.starterDir, solutionRunDir);
    prepareProject(solutionRunDir, anttHome);
    fs.copyFileSync(task.solutionFile, path.join(solutionRunDir, "src", "Lib.antt"));
    const solution = runAntt(["check", "--no-cache", path.join(solutionRunDir, "src")], solutionRunDir);

    const starterAccepted = starter.exitCode === 0;
    const starterWellFormed = starterHoles.exitCode === 0;
    const solutionAccepted = solution.exitCode === 0;
    const ok = !starterAccepted && starterWellFormed && solutionAccepted;

    return {
      id: task.id,
      directory: task.dirName,
      title: task.title,
      difficulty: task.difficulty,
      ok,
      starter: {
        expected: "fail (holes)",
        pass: starterAccepted,
        wellFormedWithHoles: starterWellFormed,
        durationMs: starter.durationMs,
        exitCode: starter.exitCode,
        command: starter.command,
        diagnostics: starter.diagnostics,
      },
      starterAllowHoles: {
        expected: "pass",
        pass: starterWellFormed,
        durationMs: starterHoles.durationMs,
        exitCode: starterHoles.exitCode,
        command: starterHoles.command,
        diagnostics: starterHoles.diagnostics,
      },
      solution: {
        expected: "pass",
        pass: solutionAccepted,
        durationMs: solution.durationMs,
        exitCode: solution.exitCode,
        command: solution.command,
        diagnostics: solution.diagnostics,
      },
      durationMs:
        Math.round((starter.durationMs + starterHoles.durationMs + solution.durationMs) * 100) / 100,
    };
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    usage();
    return 0;
  }

  const executable = ANTT_BIN.includes(path.sep) ? ANTT_BIN : findOnPath(ANTT_BIN);
  if (!executable || !fs.existsSync(executable)) {
    console.error(`antt binary not found: ${ANTT_BIN}`);
    console.error("Set ANTT_BIN to the antt executable, or put antt on PATH.");
    return 2;
  }
  const anttHome = resolveAnttHome();
  if (!anttHome) {
    console.error("Could not find AnTT's lib/ directory.");
    console.error("Set ANTT_HOME to the AnTT checkout that contains lib/.");
    return 2;
  }

  let tasks = loadTasks();
  if (opts.task !== null) {
    tasks = tasks.filter((t) => t.id === opts.task || t.dirName === opts.task);
    if (tasks.length === 0) {
      console.error(`No task matches --task ${opts.task}`);
      return 2;
    }
  }

  const startedAt = new Date();
  const start = process.hrtime.bigint();
  const results = tasks.map((task) => checkTask(task, anttHome));
  const totalMs = Number(process.hrtime.bigint() - start) / 1e6;

  const summary = {
    total: results.length,
    ok: results.filter((r) => r.ok).length,
    startersRejected: results.filter((r) => !r.starter.pass).length,
    startersWellFormed: results.filter((r) => r.starter.wellFormedWithHoles).length,
    solutionsAccepted: results.filter((r) => r.solution.pass).length,
  };

  const report = {
    benchmark: "antt-proof-benchmark",
    anttBin: ANTT_BIN,
    startedAt: startedAt.toISOString(),
    durationMs: Math.round(totalMs * 100) / 100,
    summary,
    tasks: results,
  };

  if (opts.jsonOut !== null) {
    const outPath = path.resolve(opts.jsonOut);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + "\n");
  }

  for (const r of results) {
    const status = r.ok ? "OK" : "FAIL";
    console.log(
      `[${status}] ${r.id} (${r.difficulty}) ` +
        `starter=${r.starter.pass ? "accepted" : "rejected"} ` +
        `starter+allow-holes=${r.starter.wellFormedWithHoles ? "accepted" : "rejected"} ` +
        `solution=${r.solution.pass ? "accepted" : "rejected"} ` +
        `${r.durationMs.toFixed(0)}ms`
    );
    if (!r.ok) {
      if (r.starter.pass) console.log("  ! starter was accepted; it should contain holes");
      if (!r.starter.wellFormedWithHoles) {
        console.log("  ! starter has errors beyond holes (see starterAllowHoles diagnostics)");
      }
      if (!r.solution.pass) console.log("  ! solution was rejected (see solution diagnostics)");
    }
  }
  console.log(
    `Summary: ${summary.ok}/${summary.total} tasks OK; ` +
      `${summary.startersRejected} starters rejected; ` +
      `${summary.startersWellFormed} starters well-formed with --allow-holes; ` +
      `${summary.solutionsAccepted} solutions accepted.`
  );
  if (opts.jsonOut !== null) console.log(`JSON report: ${path.resolve(opts.jsonOut)}`);

  return summary.ok === summary.total ? 0 : 1;
}

process.exit(main());
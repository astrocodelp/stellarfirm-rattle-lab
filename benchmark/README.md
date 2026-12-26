# AnTT Proof Benchmark

A small benchmark of five proof tasks for [AnTT](https://github.com/anthropics/rattle/tree/main/antt), a dependently typed proof checker with Agda-like syntax and a cubical core. Each task is a self-contained AnTT project whose `src/Lib.antt` has one or more **named holes**. The benchmark checks two things:

1. every **starter** is rejected by `antt check` (because it contains holes), and is accepted by `antt check --allow-holes` (so the holes are the only problem);
2. every **solution** is accepted by `antt check` with no holes.

The tasks use small, task-local data types so the proofs cannot be replaced by a single standard-library lookup. They exercise induction, rewriting, transitivity of equality, and the arithmetic tactic `omega`.

## Tasks

| Directory | Id | Difficulty | Goal |
|---|---|---|---|
| `tasks/01-nat-add-zero` | `nat-add-zero` | easy | `add n zero ≡ n` for a local unary `Nat`; one hole. |
| `tasks/02-nat-add-comm` | `nat-add-comm` | medium | Prove `zero-add` and `suc-add` by induction, then `add n m ≡ add m n`; three holes. |
| `tasks/03-list-length-append` | `list-length-append` | medium | For a local polymorphic list, `length (append xs ys) ≡ length xs + length ys`; one hole. |
| `tasks/04-list-reverse-append` | `list-reverse-append` | hard | Prove `append-nil` and `append-assoc`, then `reverse (append xs ys) ≡ append (reverse ys) (reverse xs)`; three holes. |
| `tasks/05-tree-mirror` | `tree-mirror` | hard | For a local binary tree, prove `mirror (mirror t) ≡ t` and `size (mirror t) ≡ size t`; two holes. Uses native `Nat` and `omega`. |

Each task directory contains:

```
task.json              id, title, difficulty, and the prompt given to an agent
starter/
  antt-project.json    AnTT project file
  src/Lib.antt         definitions plus named holes (?hole_name)
solution/
  Lib.antt             a complete proof, overlaid on the starter project
```

The runner copies `starter/` and overlays `solution/Lib.antt` when checking a solution, so a solution only has to provide the finished source file. Do not add extra modules to a solution unless you also update the starter project.

## Requirements

- Node.js 18 or newer (uses `node:fs`, `node:child_process`, and `fs.cpSync`; no npm packages).
- The AnTT binary on `PATH`, or `ANTT_BIN` set to its path.
- AnTT's `lib/` directory. The runner derives `ANTT_HOME` from the binary's location when it can. Otherwise set `ANTT_HOME` to the AnTT checkout that contains `lib/`.

The starter `antt-project.json` files contain an `@ANTT_HOME@` placeholder. The runner replaces it in a temporary copy before checking, so the tasks do not depend on a checkout's location. The `tree-mirror` task also mounts `lib/native` and enables the `nat` native extension.

## Running the benchmark

From this directory:

```sh
node runner.mjs
```

Run one task by id (or by directory name):

```sh
node runner.mjs --task nat-add-comm
```

Write the full JSON report:

```sh
node runner.mjs --json-out results.json
```

Use a different checker:

```sh
ANTT_BIN=/path/to/antt node runner.mjs
```

The runner exits 0 only if every selected task is OK: the starter is rejected, the starter passes with `--allow-holes`, and the solution passes. It exits 1 if any task is not OK and 2 for usage/setup errors.

### JSON report

The report has this shape (diagnostics are the full stdout/stderr of each `antt` invocation):

```json
{
  "benchmark": "antt-proof-benchmark",
  "anttBin": "...",
  "startedAt": "...",
  "durationMs": 802.1,
  "summary": {
    "total": 5,
    "ok": 5,
    "startersRejected": 5,
    "startersWellFormed": 5,
    "solutionsAccepted": 5
  },
  "tasks": [
    {
      "id": "nat-add-zero",
      "directory": "01-nat-add-zero",
      "title": "Nat addition: right identity",
      "difficulty": "easy",
      "ok": true,
      "starter": {
        "expected": "fail (holes)",
        "pass": false,
        "wellFormedWithHoles": true,
        "durationMs": 105.6,
        "exitCode": 1,
        "command": "...",
        "diagnostics": "..."
      },
      "starterAllowHoles": { "...": "same shape" },
      "solution": { "...": "same shape" },
      "durationMs": 155.5
    }
  ]
}
```

`pass` means "accepted by `antt check`". A task is `ok` when `starter.pass` is false, `starter.wellFormedWithHoles` is true, and `solution.pass` is true.

## Agent results

`agents.mjs` runs Claude Code on the tasks and grades the file it leaves behind:

```sh
npm run build
ANTT_BIN=/path/to/antt node benchmark/agents.mjs --models haiku,sonnet,opus --conditions checker,no-checker --trials 3
```

Results from 26 December 2026, with three trials of each of the five tasks:

| Model | AnTT through `antt-mcp` | Solved | Median time | Mean cost |
|---|---|---|---|---|
| Claude Haiku 5.5 | yes | 15/15 | 17s | $0.005 |
| Claude Haiku 5.5 | no | 14/15 | 23s | $0.014 |
| Claude Sonnet 5.6 | yes | 15/15 | 12s | $0.084 |
| Claude Sonnet 5.6 | no | 15/15 | 16s | $0.144 |
| Claude Opus 5.6 | yes | 15/15 | 15s | $0.172 |
| Claude Opus 5.6 | no | 15/15 | 19s | $0.424 |

Every run is in [results/2026-12-26-claude.json](results/2026-12-26-claude.json).

**These tasks are too easy to compare models.** 89 of 90 runs succeeded, so the pass rate does not show which model is better or whether the checker lets agents solve more. The one failure was a scope error in `tree-mirror` that `antt check` reports at once.

Runs with the checker had lower median times and mean costs for all three models. The sample is small and four agents ran at once, so treat the size of that difference as rough. Costs are what Claude Code reports at API prices.

These results replace an earlier set from the same day, in which the harness wrongly refused some reads of library files.

How it is kept fair:

- Agents have file tools confined to a copy of the starter and AnTT's `lib/`. They have no shell and no web access, and the solutions are out of reach.
- They get AnTT's `SKILL.md` as a guide, without its worked example of `mirror`, which is the answer to `tree-mirror`.
- The result is graded in a fresh project with `--no-cache`. [grade.mjs](grade.mjs) also refuses changed definitions or statements, axioms, block comments and replaced imports. It compares text and is not a proof that a submission is honest.

The proofs are standard exercises, similar ones exist in AnTT's library, and these solutions are public, so models may have seen them.

## How agents should use this benchmark

1. Pick a task and read its `task.json`; the `prompt` tells you exactly which holes to fill and what may not change.
2. Copy the starter project somewhere writable (the runner does this automatically):

   ```sh
   cp -R tasks/02-nat-add-comm/starter /tmp/nat-add-comm
   ```

3. Work in `src/Lib.antt`. Use `antt check --allow-holes` while developing, and `antt info FILE:LINE:COL` to inspect a hole's goal and context. The named holes (`?name`) mark exactly the terms you must provide.
4. Do not change the data types, definitions, or theorem statements, and do not add axioms. You may add imports and helper definitions.
5. Finish by running `antt check` on the project's `src` directory. It must report `0 with holes` and exit 0.
6. To score yourself, put your finished file at `solution/Lib.antt` in the task directory (or compare against the supplied solution) and run `node runner.mjs --task TASK_ID`.

For the AnTT language and proof workflow, read `rattle/skills/antt/SKILL.md`. The key loop is: write the signature, leave a named hole, check, read the goal, fill it, and repeat. `omega` handles native-number arithmetic goals, while `rw`, `simp`, `ap`, `sym`, and `◌∙◌` handle equational reasoning.

## Validation

All tasks were validated with a local build of `antt` using `--no-cache`:

```
[OK] nat-add-zero (easy) starter=rejected starter+allow-holes=accepted solution=accepted
[OK] nat-add-comm (medium) starter=rejected starter+allow-holes=accepted solution=accepted
[OK] list-length-append (medium) starter=rejected starter+allow-holes=accepted solution=accepted
[OK] list-reverse-append (hard) starter=rejected starter+allow-holes=accepted solution=accepted
[OK] tree-mirror (hard) starter=rejected starter+allow-holes=accepted solution=accepted
Summary: 5/5 tasks OK; 5 starters rejected; 5 starters well-formed with --allow-holes; 5 solutions accepted.
```
# AnTT Proof Benchmark

A small benchmark of eleven proof tasks for [AnTT](https://github.com/anthropics/rattle/tree/main/antt), a dependently typed proof checker with Agda-like syntax and a cubical core. Each task is a self-contained AnTT project whose `src/Lib.antt` has one or more **named holes**. The benchmark checks two things:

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
| `tasks/06-compiler-jumps` | `compiler-jumps` | expert | Code compiled for a stack machine with forward jumps computes the value of the expression; one hole. |
| `tasks/07-merge-sort` | `merge-sort` | expert | Merge sort returns a sorted list with the same elements; two holes. |
| `tasks/08-binary-multiplier` | `binary-multiplier` | expert | Shift-and-add multiplication of binary numbers gives the product of their values; one hole. |
| `tasks/09-varint-round-trip` | `varint-round-trip` | expert | LEB128-style integers are read back, in a stream, and use only bytes; three holes. |
| `tasks/10-search-tree-delete` | `search-tree-delete` | expert | Deleting from an ordered search tree removes the key, keeps the others and keeps the order; three holes. |
| `tasks/11-while-optimizer` | `while-optimizer` | expert | An optimizer for a language with loops keeps every result; one hole. |

Tasks 1 to 5 mostly name the lemmas to prove. Tasks 6 to 11 give no hints: the helper lemmas have to be found. Their reference solutions were written by Claude in trial runs of this benchmark and checked by AnTT, so these tasks are known to be within reach of the models that are measured here.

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
    "total": 11,
    "ok": 11,
    "startersRejected": 11,
    "startersWellFormed": 11,
    "solutionsAccepted": 11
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

Results from 26 December 2026, with three trials of each task.

### Tasks 6 to 11: no hints

| Model | AnTT through `antt-mcp` | Solved | Median time | Mean cost |
|---|---|---|---|---|
| Claude Haiku 5.5 | yes | 18/18 | 282s | $0.105 |
| Claude Haiku 5.5 | no | 13/18 | 352s | $0.240 |
| Claude Sonnet 5.6 | yes | 18/18 | 53s | $0.176 |
| Claude Sonnet 5.6 | no | 18/18 | 83s | $0.328 |
| Claude Opus 5.6 | yes | 18/18 | 60s | $0.454 |
| Claude Opus 5.6 | no | 17/18 | 122s | $0.999 |

Every run, with the proof it handed in, is in [results/2026-12-26-claude-expert.json](results/2026-12-26-claude-expert.json).

With the checker, agents solved 54 of 54; without it, 48 of 54. AnTT rejected all six of the failed proofs. Five of them are Haiku's, so most of the difference in the pass rate comes from one model. For all three models, runs with the checker had lower median times and about half the mean cost.

What to keep in mind:

- The sample is small: 18 runs for each row, and four agents ran at once.
- With the checker every run succeeded, so these tasks still do not show which model is best.
- The reference solutions come from the same models, in a trial of 18 runs before this one. No task was dropped after that trial, but none has been shown to be beyond them either.
- **The first grading was wrong.** It marked seven correct proofs by Haiku as failures, all with the checker, because `antt fmt` had written `x ∷ []` as `[ x ]` in the given definitions. Both texts are now compared in the layout of `antt fmt`, and `--regrade` graded the same submissions again.
- In 13 runs without the checker, one search outside the allowed folders was refused. All 13 solved their task.

### Do the messages help, or only another try?

In a second experiment, Claude Haiku 5.5 got no checker, but one message each time it stopped, for up to five attempts. The [rules](experiments/2026-12-feedback.md) were published before the first of its 144 runs.

| What the agent was told | Solved | Cost for each solved task |
|---|---|---|
| "Review your proof again" | 38/48 | $0.400 |
| Only that AnTT rejected it | 38/48 | $0.275 |
| AnTT's full output | 48/48 | $0.215 |

The full output did better than both others (p = 0.001 and p = 0.0004). Agents that were told only "rejected" rarely tried again: they asked for the output. The [results](experiments/2026-12-feedback.md#results) say what that means and what it doesn't.

### Tasks 1 to 5: lemmas named

| Model | AnTT through `antt-mcp` | Solved | Median time | Mean cost |
|---|---|---|---|---|
| Claude Haiku 5.5 | yes | 15/15 | 17s | $0.005 |
| Claude Haiku 5.5 | no | 14/15 | 23s | $0.014 |
| Claude Sonnet 5.6 | yes | 15/15 | 12s | $0.084 |
| Claude Sonnet 5.6 | no | 15/15 | 16s | $0.144 |
| Claude Opus 5.6 | yes | 15/15 | 15s | $0.172 |
| Claude Opus 5.6 | no | 15/15 | 19s | $0.424 |

Every run is in [results/2026-12-26-claude.json](results/2026-12-26-claude.json).

**Tasks 1 to 5 are too easy to compare models.** 89 of 90 runs succeeded, so the pass rate does not show which model is better or whether the checker lets agents solve more. The one failure was a scope error in `tree-mirror` that `antt check` reports at once.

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
[OK] compiler-jumps (expert) starter=rejected starter+allow-holes=accepted solution=accepted
[OK] merge-sort (expert) starter=rejected starter+allow-holes=accepted solution=accepted
[OK] binary-multiplier (expert) starter=rejected starter+allow-holes=accepted solution=accepted
[OK] varint-round-trip (expert) starter=rejected starter+allow-holes=accepted solution=accepted
[OK] search-tree-delete (expert) starter=rejected starter+allow-holes=accepted solution=accepted
[OK] while-optimizer (expert) starter=rejected starter+allow-holes=accepted solution=accepted
Summary: 11/11 tasks OK; 11 starters rejected; 11 starters well-formed with --allow-holes; 11 solutions accepted.
```
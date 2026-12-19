# 90-second demo script

## Goal

Show a real AnTT check, a real Rattle binary, and the StellarFirm proof reviewer. Do not use a mocked success screen.

A short terminal recording of the cache check and Rattle run is already in `assets/rattle-demo.mp4` and `assets/rattle-demo.gif`. The agent segment still needs to be recorded.

## Shot list

### 0:00-0:10, the problem

Terminal on macOS. Run:

```sh
./target/release/antt check docs/primer/src/Snippets.antt
```

Show the old cache warning. Cut to a title card:

```text
AnTT on macOS: the checker worked, the cache did not.
```

### 0:10-0:30, the fix

Show the patch's two functions, `own_executable` and `mach_o_build_id_of`. Keep the code on screen long enough to read the names, then run:

```sh
antt --version
```

Highlight the `.bid-...` suffix. Run the check twice. On the second run, highlight:

```text
from the cache ON TRUST: 35 of 35 imported module(s) whole
```

### 0:30-0:50, Rattle runs

Show `../examples/rattle-core-demo/main.rt`. Run:

```sh
./run-binary.sh
```

Show the output:

```text
Rattle program exit status: 55
```

Say: "This is the reference bootstrap compiler with `--unproved`, not the full verified toolchain."

### 0:50-1:15, the agent loop

Open the AnTT Proof Reviewer on StellarFirm. Give it a small project with one hole. Let it call `antt_check`, read the goal, propose a proof, and run the check again.

Show the final result only if it is a real zero exit. End on the repository and the marketplace listing.

### 1:15-1:30, close

Say:

> Rattle is early, and the full toolchain still needs Linux. But the proof loop is usable today. We're building the agent tools around it at StellarFirm. Try the proof reviewer and tell us where it breaks.

On-screen links:

- Toolkit repository: https://github.com/astrocodelp/stellarfirm-rattle-lab
- AnTT Proof Reviewer: `[add marketplace URL]`
- macOS patch and write-up: `[add article URL]`

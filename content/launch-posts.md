# Launch copy

Keep the limitations in the copy when editing it for a specific channel.

## Hacker News comment

I spent the weekend trying Rattle on an Apple Silicon Mac. AnTT built with the pinned nightly, but its cache was disabled because it reads the build id from `/proc/self/exe` and expects ELF. I patched it to fall back to `current_exe()` and read Mach-O's `LC_UUID`. The focused tests and cache suites pass now, and a warm check reuses the cache.

I also compiled a small Rattle program with the reference stage0 compiler and ran the resulting x86-64 Linux binary in Docker. It sums 1..10 and exits 55. This was `--unproved` and `core` only, so it is a pipeline test, not a verified application or the full self-hosted compiler.

Write-up, patch, and reproducible demo: https://github.com/astrocodelp/stellarfirm-rattle-lab

The part I want to explore next is the agent proof loop: a checker exposed over MCP, fast feedback on holes, and an `antt-core` recheck for results that matter. If you have tried AnTT on macOS or have ideas for proof-repair benchmarks, I'd like to compare notes.

## LinkedIn

We got a small Rattle program running this week.

Not the full self-hosted compiler. The reference bootstrap compiler, `core` only, with `--unproved`. It still felt worth doing: Rattle source went in, an x86-64 Linux binary came out, and the binary returned 55 when we ran it in Docker.

The first problem was AnTT's cache on macOS. It reads a Linux path and an ELF build id, so every check started cold. We patched it to use the running executable's path and read Mach-O's `LC_UUID` instead. The cache tests pass, and the second check now reuses the work.

We're turning this into an open toolkit: an AnTT MCP server, a GitHub Action, and a small proof benchmark. We're also building a free AnTT Proof Reviewer for StellarFirm, where an agent can check a project, explain the first error, and propose a fix for your approval.

The code and write-up are here: https://github.com/astrocodelp/stellarfirm-rattle-lab

If you work on proof assistants or agent tooling, I'd value your criticism. What would make a proof-repair benchmark worth trusting?

## Short post

We ran a Rattle program on a Mac this week. AnTT needed a macOS cache fix first. Now we're building an AnTT MCP server, a GitHub Action, and a proof benchmark around it.

Patch, tests, and the `--unproved` demo: https://github.com/astrocodelp/stellarfirm-rattle-lab

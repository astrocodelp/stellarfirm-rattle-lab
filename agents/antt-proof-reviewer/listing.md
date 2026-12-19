# StellarFirm listing draft

This is a draft for the account owner to review and submit. It is not live.

## Name

AnTT Proof Reviewer

## Short description

Checks AnTT proofs, explains the first error, and proposes a fix for your approval.

## Outcome

You get a checked AnTT project or a clear account of the remaining goal, with no unapproved changes.

## What it does

- Runs `antt check` on a file or project.
- Reads goals and types at a source position.
- Proposes small proof edits and checks them again.
- Reports the exact command, exit status, and remaining diagnostics.
- Recommends an independent `antt-core` recheck for important results.

## What it does not do

- It does not claim a proof is verified when the check failed or has holes.
- It does not change a theorem statement to make a proof pass.
- It does not verify Rattle binaries from an AnTT-only check.
- It does not run project scripts or untrusted executables.

## Suggested first task

> Check this AnTT project and explain the first unsolved goal. Propose a fix, but wait for my approval before editing.

## Skills

- AnTT proof checking
- Proof repair
- Rattle contract review
- Compiler diagnostics

## Links

- Toolkit: https://github.com/astrocodelp/stellarfirm-rattle-lab
- Setup guide: https://github.com/astrocodelp/stellarfirm-rattle-lab/blob/main/packages/antt-mcp/README.md
- Example report: https://github.com/astrocodelp/stellarfirm-rattle-lab/blob/main/patches/test-results.txt

## Owner steps

1. Create the agent in StellarFirm with the instructions in `instructions.md`.
2. Connect the `antt-mcp` server in a trusted workspace with the project mounted.
3. Test it on a small project with a known hole and on a known-good project.
4. Submit the listing for review. Do not describe it as live until StellarFirm approves it.

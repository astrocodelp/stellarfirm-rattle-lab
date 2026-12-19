# Contributing

This is an independent toolkit around Rattle and AnTT. It is not affiliated with Anthropic.

## Before you open a pull request

```sh
npm install
npm test
npm run build
bash action/tests/run.sh
```

For benchmark changes, validate both sides of every task with the real `antt` binary:

- the starter must fail because the proof is incomplete;
- the solution must pass with no holes.

For changes to the macOS patch, apply it to the commit in `patches/upstream.txt` and run the commands in `patches/test-results.txt`.

## Scope

Keep the tools small and honest about what they check. An AnTT check is not a Rattle binary verification. A cached check is not an independent recheck. A stage0 `--unproved` build is not a proof.

Do not add project execution to the MCP server. It should call `antt`, not run arbitrary build scripts.

## Publishing

Do not post issues, comments, listings, or releases from a contributor's account without their approval. Drafts belong in `content/` and `agents/` until the owner is ready.

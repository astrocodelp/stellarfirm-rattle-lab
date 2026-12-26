# StellarFirm Rattle Lab

Agent tools and reproducible examples for [Rattle](https://github.com/anthropics/rattle) and AnTT, built by [StellarFirm](https://stellarfirm.ai).

Rattle is a research preview. This repository is independent work and is not affiliated with Anthropic. The upstream compiler is not accepting contributions right now, so the patches here are published as a fork-friendly series with tests and reproduction steps.

Feedback thread on Rattle: [anthropics/rattle#62](https://github.com/anthropics/rattle/issues/62).

## What is here

| Path | What it does |
| --- | --- |
| `packages/antt-mcp` | MCP server for `antt check`, `info`, `type`, `nf`, and `fmt` |
| `action` | Composite GitHub Action that checks AnTT projects in CI |
| `benchmark` | Small AnTT proof tasks with a runner and validated solutions |
| `examples/rattle-core-demo` | A Rattle program, its x86-64 Linux binary, and the commands that built it |
| `patches` | macOS AnTT cache fix with tests |
| `agents/antt-proof-reviewer` | StellarFirm agent instructions and listing draft |
| `content` | Technical write-up, demo script, and launch copy |

## Quick start: MCP server

The server is on npm as [`@stellarfirm.ai/antt-mcp`](https://www.npmjs.com/package/@stellarfirm.ai/antt-mcp). It needs Node.js 20 or newer and an `antt` executable, which the package does not include: build it with `cargo build --release -p antt` in the `antt` folder of [anthropics/rattle](https://github.com/anthropics/rattle).

Add this to your MCP client:

```json
{
  "mcpServers": {
    "antt": {
      "command": "npx",
      "args": ["-y", "@stellarfirm.ai/antt-mcp"],
      "env": {
        "ANTT_BIN": "/absolute/path/to/antt",
        "ANTT_WORKSPACE_ROOT": "/absolute/path/to/your/antt/project"
      }
    }
  }
}
```

To run it from a checkout instead, see the [package README](packages/antt-mcp/README.md#setup).

The server passes arguments directly to `antt` without a shell and rejects paths outside `ANTT_WORKSPACE_ROOT`. It does not make an untrusted project safe to execute. Treat project files and build scripts as untrusted input.

## Quick start: Rattle demo

```sh
cd examples/rattle-core-demo
./run-binary.sh
```

Expected output:

```text
Rattle program exit status: 55
```

[Watch the terminal clip](content/assets/rattle-demo.mp4).

This runs the checked-in x86-64 Linux binary in Docker. The program was built with Rattle's reference/bootstrap compiler and `--unproved`. It uses `core` only. It is a pipeline test, not a verified Rattle application.

## Tests

```sh
npm test
npm run build
```

The MCP package has unit tests and a stdio integration test. The GitHub Action has a self-contained test script. The benchmark needs a local `antt` binary:

```sh
npm run test:action
ANTT_BIN=/path/to/antt npm run benchmark
```

## Why we built this

Rattle is designed for agent-authored proofs. That needs more than a compiler. Agents need a checker they can call, diagnostics they can act on, and a way to prove that a claimed result was checked.

StellarFirm is where we are packaging this work as a free AnTT Proof Reviewer. The agent checks a project, explains the first error, and proposes a fix for your approval. The toolkit stays open so the workflow is useful outside StellarFirm too.

## License

Apache-2.0. Rattle and AnTT are Copyright 2026 Anthropic PBC and licensed under Apache-2.0, except where their repository says otherwise.

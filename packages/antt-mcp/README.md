# @stellarfirm.ai/antt-mcp

An MCP server for [AnTT](https://github.com/anthropics/rattle/tree/main/antt), the dependent type theory and proof assistant used by Rattle.

It gives an agent a small set of tools:

| Tool | Purpose |
| --- | --- |
| `antt_version` | Show the executable version and build identity |
| `antt_check` | Check a file or project, with optional holes, limits, and cache control |
| `antt_info` | Read a goal, type, or definition at a source position |
| `antt_type` | Show a name's type |
| `antt_nf` | Evaluate a definition to normal form |
| `antt_fmt` | Check formatting, or apply it when `check` is false |

## Setup

You need an `antt` executable. The package does not include one; build it with `cargo build --release -p antt` in the `antt` folder of [anthropics/rattle](https://github.com/anthropics/rattle).

```json
{
  "mcpServers": {
    "antt": {
      "command": "npx",
      "args": ["-y", "@stellarfirm.ai/antt-mcp"],
      "env": {
        "ANTT_BIN": "/absolute/path/to/antt",
        "ANTT_WORKSPACE_ROOT": "/absolute/path/to/project"
      }
    }
  }
}
```

`ANTT_BIN` defaults to `antt` on `PATH`. `ANTT_WORKSPACE_ROOT` defaults to the current directory. `ANTT_TIMEOUT_MS` defaults to 300000.

To run from a checkout, use `npm install && npm run build`, then set `command` to `node` and `args` to the absolute path of `dist/index.js`.

## Safety

- Arguments go directly to `antt` without a shell.
- Paths must resolve inside `ANTT_WORKSPACE_ROOT`, including symlinks.
- Output is capped at 10 MiB per call.
- Checks are killed after the configured timeout.
- `antt_fmt` defaults to check-only.

These measures do not make an untrusted AnTT project safe. AnTT projects can enable native extensions, and build scripts can run arbitrary commands. Use a container or disposable workspace for code you do not trust.

## Development

```sh
npm test
npm run lint
npm run build
```

The tests include a real MCP client/server round trip over stdio using a fake `antt` executable, so they do not need a Rattle checkout.

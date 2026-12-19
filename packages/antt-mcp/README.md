# @stellarfirm/antt-mcp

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

## Run

```sh
npm install
npm run build
ANTT_BIN=/path/to/antt \
ANTT_WORKSPACE_ROOT=/path/to/project \
node dist/index.js
```

`ANTT_BIN` defaults to `antt` on `PATH`. `ANTT_WORKSPACE_ROOT` defaults to the current directory. `ANTT_TIMEOUT_MS` defaults to 300000.

## Client configuration

```json
{
  "mcpServers": {
    "antt": {
      "command": "node",
      "args": ["/absolute/path/to/antt-mcp/dist/index.js"],
      "env": {
        "ANTT_BIN": "/absolute/path/to/antt",
        "ANTT_WORKSPACE_ROOT": "/absolute/path/to/project"
      }
    }
  }
}
```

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

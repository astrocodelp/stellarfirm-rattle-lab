# AnTT Check Action

Runs `antt check` on an AnTT project and fails the workflow when AnTT rejects a proof. It can restore and save `~/.cache/antt` with `actions/cache`.

The action does not install AnTT. Build it in an earlier step or point `antt-path` at an existing binary.

## Usage

```yaml
- uses: actions/checkout@v4

- name: Check AnTT proofs
  uses: ./action
  with:
    project: .
    antt-path: antt
```

If the action lives in another repository, use `OWNER/REPO/action@REF` instead of `./action`.

## Inputs

| Input | Default | Description |
| --- | --- | --- |
| `project` | `.` | AnTT project file or directory to check, relative to `working-directory`. |
| `antt-path` | `antt` | Path to the `antt` executable, or a command name on `PATH`. Relative paths are resolved from the workspace, not `working-directory`. |
| `allow-holes` | `false` | Pass `--allow-holes` so declarations with named holes are admitted. |
| `no-cache` | `false` | Pass `--no-cache` so every declaration is checked from source. |
| `step-limit` | empty | Per-declaration step limit, for example `50000000`. |
| `memory-limit` | empty | Value memory limit, for example `8GiB`. |
| `jobs` | empty | Number of parallel checking jobs, passed as `-j`. |
| `cache` | `true` | Restore and save `~/.cache/antt` with `actions/cache`. |
| `cache-key-prefix` | `antt` | Prefix for the cache key. |
| `working-directory` | `.` | Directory to run `antt check` in. |

`cache` and `no-cache` are independent. `cache: false` skips the GitHub cache step, while `no-cache: true` tells AnTT to ignore its on-disk cache for the run.

## Outputs

| Output | Description |
| --- | --- |
| `cache-hit` | `true` when `~/.cache/antt` was restored exactly. Empty when `cache` is `false`. |

## Complete workflow: build AnTT from source

This workflow clones [anthropics/rattle](https://github.com/anthropics/rattle), builds `antt`, caches the build, and checks the project. The AnTT README estimates about 15 minutes and 9 GiB of memory for the build. The Ubuntu runner has the C compiler and rustup needed; the pinned toolchain in `rust-toolchain.toml` is fetched automatically.

```yaml
name: AnTT check

on:
  push:
  pull_request:
  workflow_dispatch:

jobs:
  antt-check:
    runs-on: ubuntu-latest
    steps:
      - name: Check out project
        uses: actions/checkout@v4

      - name: Check out AnTT source
        id: antt-source
        run: |
          git clone --depth 1 https://github.com/anthropics/rattle.git "$RUNNER_TEMP/rattle"
          echo "commit=$(git -C "$RUNNER_TEMP/rattle" rev-parse HEAD)" >> "$GITHUB_OUTPUT"

      - name: Cache AnTT build
        uses: actions/cache@v4
        with:
          path: |
            ${{ runner.temp }}/rattle/antt/target
            ~/.cargo/registry
            ~/.cargo/git
          key: antt-build-${{ runner.os }}-${{ steps.antt-source.outputs.commit }}

      - name: Build AnTT
        working-directory: ${{ runner.temp }}/rattle/antt
        run: cargo build --release -p antt

      - name: Check AnTT project
        uses: ./action
        with:
          project: .
          antt-path: ${{ runner.temp }}/rattle/antt/target/release/antt
          jobs: 2
```

To also build the slow core checker, use `cargo build --release -p antt -p antt-core`.

## Using an existing binary

If a previous job or a self-hosted runner already has AnTT, skip the build:

```yaml
- uses: actions/checkout@v4

- name: Check AnTT proofs
  uses: ./action
  with:
    project: src
    antt-path: /opt/antt/bin/antt
    jobs: 4
```

## Caching

When `cache` is `true`, the action restores `~/.cache/antt` before checking and saves it afterward. The key is:

```
<cache-key-prefix>-<os>-<arch>-<hash of **/*.antt>
```

If no exact key matches, the most recent cache with the same prefix, OS, and architecture is restored. Set `cache: false` to skip both restore and save.

For a final verification that trusts nothing on disk, set `no-cache: true` instead of relying on the restored cache.

## Exit codes

The script propagates AnTT's exit code:

| Code | Meaning |
| --- | --- |
| 0 | Accepted. |
| 1 | Refused: something in the text is wrong or unfinished. |
| 2 | AnTT was called incorrectly or a file could not be read. |
| 3 | AnTT could not decide, usually because a step, memory, or stack limit was reached. |

Invalid action inputs fail before AnTT runs, with an `::error::` annotation.

## Security

Inputs are passed to the check script through environment variables, validated, and then passed to `antt` as quoted array elements. The script never uses `eval` or interpolates input values into shell source, so paths containing spaces or shell metacharacters are safe.

## Tests

```sh
bash action/tests/run.sh
```

The test suite is self-contained. It creates a fake `antt` executable and checks argument passing, cache handling, input validation, and exit-code propagation. No AnTT installation is required.
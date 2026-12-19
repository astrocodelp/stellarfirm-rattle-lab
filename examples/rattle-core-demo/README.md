# Rattle core demo

A Rattle program that sums the integers from 1 through 10 and returns the result as its exit status.

```rattle
fn main() -> u8 {
    let mut sum = 0u8;
    let mut i = 1u8;
    while i <= 10u8 {
        sum += i;
        i += 1u8;
    }
    sum
}
```

## Run the checked-in binary

```sh
./run-binary.sh
```

Expected output:

```text
Rattle program exit status: 55
```

The binary is an x86-64 Linux executable. The script runs it in an Ubuntu container, so it also works on Apple Silicon with Docker Desktop.

## Rebuild it

This uses Rattle's reference/bootstrap compiler, not the full self-hosted compiler. It compiles `core` and the demo with AnTT and passes `--unproved`, so it does not check contracts or produce a verified binary.

On an x86-64 Linux machine with the Rattle repository and its AnTT build:

```sh
export RATTLE_HOME=/path/to/rattle
export ANTT_BIN="$RATTLE_HOME/antt/target/release/antt"
export WORK=/tmp/rattle-core-demo-work
export JOBS=4 JOB_MEMORY=4
mkdir -p "$WORK"
sed -e "s|@RATTLE_HOME@|$RATTLE_HOME|g" \
    -e "s|@DEMO_DIR@|$(pwd)|g" \
    crates.in > crates.generated
bash "$RATTLE_HOME/rattle/reference/stage0/stage0.sh" \
  --unproved crates.generated ./sum
```

On macOS, the bootstrap scripts need Bash 4.4 or newer and GNU userland tools. They also call `/bin/bash` directly. A Linux container is the simpler route. See `../../content/rattle-on-macos.md` for the exact setup used here.

## Artifact

- `artifacts/sum`: x86-64 Linux ELF, built with the reference compiler.
- `artifacts/sum.sha256`: its checksum.
- `artifacts/run.txt`: the command output from the run used in the write-up.

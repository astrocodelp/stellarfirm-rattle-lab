# Running Rattle on a Mac, and what broke first

Rattle's README asks for x86-64 Linux, AVX2, and a few hours of patience. I have an Apple Silicon Mac and a low tolerance for not trying things. So I started with AnTT, the proof assistant underneath Rattle, and worked up to a small Rattle binary.

Two things came out of it: a macOS fix for AnTT's cache, and a Rattle program that compiled to an x86-64 Linux executable and ran in Docker.

![AnTT check and the Rattle demo running in a terminal](assets/rattle-demo.gif)

## AnTT built fine. Its cache did not.

The pinned Rust nightly built AnTT in about nine minutes. Then every check printed this:

```text
antt: cache: antt cannot tell which build it is: it cannot open its own executable to read the build id (/proc/self/exe: No such file or directory (os error 2)).
```

AnTT identifies a build by the linker's build id. On Linux it reads that id from `/proc/self/exe`. macOS has neither `/proc` nor ELF binaries, so AnTT disabled the cache and repeated the work on every run.

The fix has two parts:

1. Open `/proc/self/exe` when it exists, and fall back to `std::env::current_exe()` elsewhere.
2. Read the GNU build-id note from ELF files and the `LC_UUID` load command from 64-bit little-endian Mach-O files.

I left universal binaries uncached. A universal file has a different UUID for each architecture, and using the wrong slice's UUID would make the cache identity unsound.

The patch is in [the toolkit repository](https://github.com/astrocodelp/stellarfirm-rattle-lab/blob/main/patches/antt-macos-cache.patch). On macOS arm64, the focused tests and cache suites pass:

```text
cargo test -p antt-elab build_
5 passed

cargo test -p antt --test cli_print_json
11 passed

cargo test -p antt --test cli_dir_cache
24 passed
```

A cold check now writes the cache. A warm check reuses all 35 imported modules and 98 declaration groups, without the warning.

## A small Rattle program

The full Rattle compiler is a much bigger job, so I used the reference compiler in `rattle/reference/stage0`. It compiles Rattle source through AnTT and the bootstrap backend. I gave it `core` and this program:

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

It produced a 104 KB x86-64 Linux executable. I ran that file in an Ubuntu container:

```text
$ ./run-binary.sh
Rattle program exit status: 55
```

That is the result I wanted: Rattle source went in, a native x86-64 binary came out, and the binary did the arithmetic.

There is an important limit here. The bootstrap command uses `--unproved`. This run did not verify a contract, and it did not use the full self-hosted compiler. It also used only `core`, not `std`. Treat it as a pipeline test, not as evidence that a verified Rattle application is running on macOS.

## Why I'm interested

Rattle's most interesting claim is that agents can write systems code and carry a proof all the way down to the executable. That only works if the proof loop is cheap enough for an agent to use repeatedly.

The cache fix is a small example. The larger work is tooling: a checker an agent can call, useful errors, fast feedback, and an independent recheck when a result matters.

We're building those pieces in the open in this repository, along with a free AnTT proof reviewer for StellarFirm. The goal is to make it easier to try agent-written proofs without first assembling a research toolchain by hand.

## Related work

I only patched AnTT's cache and ran a small demo. If you want the compiler itself on a Mac, or help setting up Linux, look at these independent projects:

- [xymoxy/rattle](https://github.com/xymoxy/rattle): a self-hosted Apple Silicon port of the compiler and AnTT. Its README says the ARM64 machine code is tested, not proved. It accepts contributions for the port.
- [roscopeco/rattle](https://github.com/roscopeco/rattle): an arm64 port whose baseline code generator is checked by AnTT against an arm64 model, according to its README.
- [Zdgsd/rattle-doctor](https://github.com/Zdgsd/rattle-doctor): a script that checks whether a machine is ready to build Rattle.

I haven't tested them.

If you try the patch or the demo, I'd like to hear where it breaks. The upstream project is not accepting contributions right now, but it is asking for feedback, and concrete reports are useful. I opened [issue #62](https://github.com/anthropics/rattle/issues/62) for this experiment.

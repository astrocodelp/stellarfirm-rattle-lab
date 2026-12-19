# Patches

These patches are local, upstream-ready changes kept outside the Rattle repository because the upstream project is a research preview and is not accepting contributions.

## antt-macos-cache.patch

Adds macOS support to AnTT's cache identity:

- falls back to `std::env::current_exe()` when `/proc/self/exe` is unavailable;
- reads `LC_UUID` from 64-bit little-endian Mach-O executables;
- keeps the existing ELF GNU build-id path;
- leaves universal binaries uncached because each architecture has its own UUID;
- adds regression tests and updates the cache documentation.

Apply it to the commit recorded in `upstream.txt`:

```sh
git apply antt-macos-cache.patch
```

The patch was tested on macOS arm64 with the pinned Rust nightly. See `../content/rattle-on-macos.md` for the commands and results.

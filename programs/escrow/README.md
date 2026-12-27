# escrow

A small Rattle program that proves on [Preview 4](https://github.com/rattle-foundation/rattle/releases/tag/v0.1.0-preview.4). An escrow takes deposits and gives a linear `Ticket` for each one. `release` pays a ticket out minus a fee, or hands it back if the escrow can't cover it.

```console
$ cargo-rattle prove
$ cargo-rattle test
$ cargo-rattle run
```

What is proved: all money taken in is held, kept as a fee or paid out, and each deposit and release moves exactly the amounts that its contract names. `sum` returns the true sum or `None`.

What is not: that every ticket is released. A linear value can't be dropped by accident, but code can still take a `Ticket` apart, as the tests do. A ticket also doesn't record which escrow it came from.

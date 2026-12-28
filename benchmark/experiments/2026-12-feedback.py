#!/usr/bin/env python3
"""The numbers of 2026-12-feedback.md, from the published runs. Needs only Python 3."""

import json
from collections import Counter
from math import comb
from pathlib import Path

GROUPS = ["review", "verdict", "message"]
results = Path(__file__).parent.parent / "results" / "2026-12-28-haiku-feedback.json"
runs = json.loads(results.read_text())["runs"]
tasks = sorted({run["task"] for run in runs})


def of(group, task=None):
    return [run for run in runs if run["condition"] == group and task in (None, run["task"])]


def solved(some):
    return sum(run["solved"] for run in some)


def exact_cmh(one, two, count=solved):
    """Two-sided exact test: all ways to share out each task's solved runs between two groups."""
    spread = {0: 1.0}
    for task in tasks:
        a, b = of(one, task), of(two, task)
        total = count(a) + count(b)
        ways = {
            k: comb(len(a), k) * comb(len(b), total - k) / comb(len(a) + len(b), total)
            for k in range(max(0, total - len(b)), min(len(a), total) + 1)
        }
        joined = Counter()
        for x, p in spread.items():
            for k, q in ways.items():
                joined[x + k] += p * q
        spread = joined
    seen = spread[count(of(one))]
    return sum(p for p in spread.values() if p <= seen * (1 + 1e-9))


first = [run["attempts"][0]["solved"] for run in runs]
print(f"{len(runs)} runs, ${sum(run['costUsd'] for run in runs):.2f}; first attempt solved in {sum(first)}\n")
for group in GROUPS:
    some = of(group)
    failed = [run for run in some if not run["attempts"][0]["solved"]]
    cost = sum(run["costUsd"] for run in some)
    after = sum(run["costUsd"] - run["attempts"][0]["costUsd"] for run in some)
    print(
        f"{group:8} solved {solved(some)}/{len(some)}, after a failed first attempt {solved(failed)}/{len(failed)}; "
        f"${cost / len(some):.3f} a run, ${cost / solved(some):.3f} a solved task, ${after:.2f} spent after first attempts"
    )
    print("         " + ", ".join(f"{task} {solved(of(group, task))}/{len(of(group, task))}" for task in tasks))
    print(f"         attempts used: {dict(sorted(Counter(len(run['attempts']) for run in some).items()))}")

print()
for other in ["review", "verdict"]:
    print(f"message against {other}: p = {exact_cmh('message', other):.5f}")
print(f"verdict against review: p = {exact_cmh('verdict', 'review'):.5f} (not planned)")


def ever(some):
    return sum(any(attempt["solved"] for attempt in run["attempts"]) for run in some)


print(f"\nreview, if any attempt counts: {ever(of('review'))}/{len(of('review'))}, against message p = {exact_cmh('message', 'review', ever):.5f}")
broken = [run for run in of("review") if any(a["solved"] for a in run["attempts"]) and not run["solved"]]
print(f"review runs that broke a right proof and never mended it: {len(broken)} ({', '.join(run['task'] for run in broken)})")
for group in GROUPS:
    pairs = [(a, b) for run in of(group) for a, b in zip(run["attempts"], run["attempts"][1:]) if not a["solved"]]
    changed = sum(a["submission"] != b["submission"] for a, b in pairs)
    print(f"{group}: changed the file after {changed} of {len(pairs)} messages about a proof that was wrong")
fixes = Counter(next(i for i, a in enumerate(run["attempts"]) if a["solved"]) + 1 for run in of("message") if not run["attempts"][0]["solved"])
print(f"message: attempt that solved it, after a failed first one: {dict(sorted(fixes.items()))}")

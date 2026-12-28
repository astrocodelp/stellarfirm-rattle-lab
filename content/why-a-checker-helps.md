# Why a proof checker made AI agents more reliable and cheaper

In our benchmark, agents that could run a proof checker solved 54 of 54 tasks. Agents without it solved 48 of 54 and cost about twice as much. The test is small, so this page looks at what the data supports and what it doesn't.

The numbers come from [the 108 published runs](https://github.com/astrocodelp/stellarfirm-rattle-lab/blob/main/benchmark/results/2026-12-26-claude-expert.json). The file holds each run's cost, turns, tool calls and submitted proof. We wrote the benchmark and ran it, and nobody else has repeated it yet.

## Tests and proofs

Take merge sort. A test says that `sort([3, 1, 2])` gives `[1, 2, 3]`. A thousand tests say it for a thousand lists.

A proof covers every list. In [our merge sort task](https://github.com/astrocodelp/stellarfirm-rattle-lab/tree/02e4c96/benchmark/tasks/07-merge-sort), the agent has to prove two statements: the result is sorted, and it has the same elements as the input. Without the second one, a function that always returns an empty list would pass.

So a proof is only as good as its statement. The checker confirms that the proof fits the statement. Whether the statement says what you meant is still for a person to judge.

## What the checker changes

An agent writes a proof, runs the checker, reads the error and fixes that line. Without the checker, it can only read its own work again.

Here is a real failure. Claude Haiku worked on [an optimizer for a small language with loops](https://github.com/astrocodelp/stellarfirm-rattle-lab/tree/02e4c96/benchmark/tasks/11-while-optimizer), without the checker, and handed in a proof that used one name twice. When we graded it, AnTT answered:

```text
Lib.antt:145:53: Scope: `h2` is bound twice in one left-hand side (in `smart-seq-sem`)
```

That is a small slip with an exact location. The agent never saw the message, because it had already stopped and reported success.

All six failures went that way. No run hit its limit of $5 or 30 minutes. Each agent ended by itself with a proof that AnTT rejects.

## The results

Three Claude models, six tasks, three trials each, with and without the checker:

| Model | Solved with | Solved without | Mean cost with | Mean cost without | Median turns with | Median turns without |
|---|---|---|---|---|---|---|
| Haiku 5.5 | 18/18 | 13/18 | $0.105 | $0.240 | 20.5 | 15 |
| Sonnet 5.6 | 18/18 | 18/18 | $0.176 | $0.328 | 11 | 11.5 |
| Opus 5.6 | 18/18 | 17/18 | $0.454 | $0.999 | 14.5 | 18.5 |
| All | 54/54 | 48/54 | $0.245 | $0.522 | 15.5 | 15 |

**The cost result is the stronger one.** Each model did each task both ways, which gives 18 comparisons. The checker was cheaper in all 18, by 25% to 74%. Per solved task, the cost was $0.245 with it and $0.587 without.

**The pass rate result is weaker.** Five of the six failures are Haiku's. Sonnet solved everything both ways. Fisher's exact test gives p = 0.03 for all runs and p = 0.05 for Haiku alone, but it treats the runs as independent. They aren't: there are only six tasks, and Haiku's failures sit in three of them. The real evidence is thinner than those numbers suggest.

## Was it only extra tries?

This is the best objection, and the data answers part of it.

**It wasn't extra money.** The agents without the checker spent more and solved less.

**It wasn't extra turns overall.** The median was 15.5 turns with the checker and 15 without. Sonnet and Opus took fewer turns with it.

**For Haiku, more tries may be part of it.** It took more turns with the checker, 20.5 against 15, and Haiku is where most of the gain in the pass rate is. This experiment can't say whether the error messages helped, or whether being told "not done yet" was enough.

**We don't know why it was cheaper.** Agents with the checker made more edits, with a median of 5 against 2, and still cost less. One explanation is that checking a proof by reading it takes a lot of reasoning, and a tool call replaces that. We didn't record tokens by type, so this is a guess.

## Other limits

- **The tasks are too easy at the top.** With 54 of 54 solved, we can't see where the checker stops helping.
- **All the models come from one company.**
- **The models may have seen similar proofs.** Merge sort is a textbook exercise.
- **The reference solutions came from the same models**, so we knew that the tasks were within their reach.
- **Our first grading was wrong.** It rejected seven correct proofs because of a formatting difference. We fixed it, graded the same submissions again and [wrote it down](https://github.com/astrocodelp/stellarfirm-rattle-lab/blob/02e4c96/benchmark/README.md#agent-results).

An [easier set of five tasks](https://github.com/astrocodelp/stellarfirm-rattle-lab/blob/main/benchmark/results/2026-12-26-claude.json), with 90 runs, showed the same pattern in cost. Its pass rates say nothing, since 89 of the 90 runs succeeded.

## What this means for production

These tasks are proofs about small programs. They are not features in a real codebase, so don't expect the same savings there. The trade-offs look like this:

- **You have to write the statement.** For parsers, permissions, money and compilers, that can be worth it. For a settings page, it rarely is.
- **A correct proof can still miss the point.** Our [escrow example](https://github.com/astrocodelp/stellarfirm-rattle-lab/tree/8cc2a30/programs/escrow) proves that its books always balance. It doesn't prove that every customer gets paid.
- **You still trust the checker** and the tools around it.
- **The tools are young.** Anthropic's [Rattle and AnTT](https://github.com/anthropics/rattle) are a research preview that is not maintained.

The cheaper lesson applies without any proofs: give an agent a fast check that names the exact line, and don't accept "done" until it passes. We expect type checkers and good tests to help in the same way, but we haven't measured that.

## The next experiment

**The claim to test:** the content of the error messages helps, and not only the chance to try again.

Run Haiku on the six tasks, ten times each, in four groups with the same limit on cost:

| Group | What the agent gets after each attempt |
|---|---|
| A | Nothing. It stops when it wants, as in our runs without the checker. |
| B | "Review your proof again", until the money is used up. |
| C | Only "accepted" or "rejected". |
| D | The full error message. |

That is 240 runs. At the costs above it would take roughly $25 to $60. The rules, the limit and the analysis get published before the first run, and results are compared within each task.

**What would prove us wrong:**

- If B solves as many tasks as D, trying again is enough and the checker isn't what helps.
- If C does as well as D in both solved tasks and cost, knowing that a proof is wrong is enough, and the messages add nothing.

If C and D both solve everything, the pass rate can't separate them. Then only cost can, and the pass rate question needs harder tasks.

---

astrocode.tech | stellarfirm.ai

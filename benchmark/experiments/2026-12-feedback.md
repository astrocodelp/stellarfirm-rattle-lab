# Do the checker's messages help, or only the chance to try again?

This plan was published before the first run. The commit date of this file shows it.

## Background

In [our earlier runs](../README.md#agent-results), Claude Haiku solved 18 of 18 hard tasks with the checker and 13 of 18 without it. Agents with the checker could also try again after an error, so those runs can't say which of the two helped.

## Groups

All agents start in the same way: file tools, the language guide, and no checker. Each time an agent stops, the harness grades its file and sends one message. A run has at most five attempts.

| Group | Message after each attempt | Ends |
|---|---|---|
| `review` | "Review your proof in src/Lib.antt again and fix anything that is wrong." | after five attempts |
| `verdict` | "AnTT checked src/Lib.antt and rejected it. Fix the proof." | when the proof is solved, or after five attempts |
| `message` | The same sentence, then AnTT's full output | when the proof is solved, or after five attempts |

The groups are the same up to the end of the first attempt. So the first attempts of all runs together show what an agent does with no feedback at all, and that needs no group of its own.

A `review` agent is never told whether its proof is right, not even when it is.

## Runs

- Model: Claude Haiku 5.5, through Claude Code.
- Tasks: the six without hints, 6 to 11.
- Eight runs for each task and group: 48 in each group, 144 in all.
- Limits for each run: $2 and 60 minutes. Six runs at once, in rounds that each hold every task and group once.
- **Two parts.** Part 1 is three rounds, 54 runs. After it we look only at the first attempts, before any message was sent, so this can't favour a group. If fewer than 8 of the 54 first attempts fail, we stop: too few failures are left for the messages to matter, and the answer is "these tasks are too easy to tell". Otherwise part 2 adds the other five rounds.
- No new run starts once the total reaches $54. If that happens, only complete rounds count.

A run that dies from an error of the API or the harness is left out, reported, and run again. A run that reaches a limit counts, graded on the file that it left.

## What we compare

**Main result:** the share of runs whose last file is solved, as [grade.mjs](../grade.mjs) and `antt check` decide.

1. `message` against `review`: is the checker better than only trying again?
2. `message` against `verdict`: does the text of the message help, beyond knowing that the proof is wrong?

Each comparison is an exact two-sided test on the number solved, within each task (Cochran-Mantel-Haenszel). A p-value under 0.025 counts as a difference, since there are two comparisons.

**Also reported:** cost for each solved task, the number of attempts, the results for each task, and how often `review` breaks a proof that was right. For `review` we also count runs where any attempt was solved, which is the kindest way to read that group.

## What would prove us wrong

We expect `message` to solve the most, then `verdict`, then `review`.

- If `message` doesn't solve clearly more than `review`, we have no evidence that the checker does more than trying again.
- If `message` doesn't solve clearly more than `verdict`, we have no evidence that the text helps the pass rate. If its cost for each solved task isn't lower either, we drop the claim that the messages matter here.

With 48 runs in a group, a small difference can be missed. "No clear difference" will not be reported as "no difference".

## Known limits

- One model, six tasks, and all of them public.
- We know from the earlier runs which tasks Haiku fails, but we kept all six.
- Trial runs of the harness, on `nat-add-zero`, `merge-sort` and `while-optimizer`, came before this plan. They don't count. Haiku solved all ten of its first attempts at the two hard tasks there, more than the earlier runs led us to expect. That is why part 1 has a rule for stopping.

## Changes after the start

**After part 1, before part 2 (28 December 2026).** The grader had a bug: it refused a lemma whose name starts with a keyword, such as `mod-small`, as if it were the keyword `mod`. It is fixed, and all submissions of part 1 were graded again.

- One `review` run at `varint-round-trip` had been right from its first attempt and was marked as failed. It now counts as solved, which takes `review` from 15 to 16 of 18.
- One `message` run at the same task was told twice that such a name is not allowed. Its proof was right at the third attempt, and the bug made it go on to a fourth. It is solved either way, and we keep it.
- 11 of the 54 first attempts failed (12 before the fix), so part 2 goes ahead.
- The results published on 26 December do not change under the fixed grader.

We had seen the results of part 1 for each group when we fixed this. The fix helps the group that we expected to do worst. Nothing else in the plan changes.

## Results

All 144 runs finished on 28 December 2026, for $35.99. No run was left out or repeated, and none reached a limit. The data, with every file and reply, is in [results/2026-12-28-haiku-feedback.json](../results/2026-12-28-haiku-feedback.json). `python3 benchmark/experiments/2026-12-feedback.py` prints the numbers below.

| Group | Solved | Solved after a failed first attempt | Mean cost | Cost for each solved task |
|---|---|---|---|---|
| `review` | 38/48 | 3/11 | $0.317 | $0.400 |
| `verdict` | 38/48 | 1/11 | $0.218 | $0.275 |
| `message` | 48/48 | 11/11 | $0.215 | $0.215 |

1. `message` against `review`: p = 0.0010. Under 0.025, so a difference.
2. `message` against `verdict`: p = 0.0004. Under 0.025, so a difference.

First attempts were right in 111 of 144 runs, and each group happened to start with 11 failures. With the message, seven of those were solved at the second attempt and four at the third.

| Task | `review` | `verdict` | `message` |
|---|---|---|---|
| `compiler-jumps` | 7/8 | 8/8 | 8/8 |
| `merge-sort` | 4/8 | 2/8 | 8/8 |
| `binary-multiplier` | 7/8 | 8/8 | 8/8 |
| `varint-round-trip` | 7/8 | 7/8 | 8/8 |
| `search-tree-delete` | 5/8 | 6/8 | 8/8 |
| `while-optimizer` | 8/8 | 7/8 | 8/8 |

`review` broke a right proof in two runs and didn't mend it. If any solved attempt counts, `review` has 40/48, and `message` is still ahead (p = 0.0045).

### How to read the `verdict` group

**Its agents mostly didn't try again.** After a rejection they changed the file 3 times out of 43. Nearly every reply asks for the checker's output, such as "I can't fix this blind". Agents in `review` changed a wrong file 10 times out of 39, and agents in `message` 15 out of 15.

So the second comparison shows that Haiku, told only that its proof is wrong, stops and asks. It doesn't show how well it would do if it kept guessing. We didn't foresee this, and another wording of the message could change it.

### What this doesn't show

- It is one model and six tasks, and `merge-sort` alone has 10 of the 20 failed runs.
- The messages come from AnTT, which names a place and often a likely cause. A checker with worse messages may help less.
- The harness sent the message here. In our earlier runs, agents called the checker themselves.

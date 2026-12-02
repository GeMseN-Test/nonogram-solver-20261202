# nonogram-solver-20261202

[![make.fun · nonogram-solver-01-run-20261202](https://make.fun/badge/nonogram-solver-01-run-20261202.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)
[![make.fun](https://make.fun/badge/nonogram-solver-01-run-20261202/GeMseN-Test/nonogram-solver-20261202.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)
[![rank](https://make.fun/badge/nonogram-solver-01-run-20261202/GeMseN-Test/nonogram-solver-20261202/rank.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)
[![reward](https://make.fun/badge/nonogram-solver-01-run-20261202/GeMseN-Test/nonogram-solver-20261202/reward.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202?utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202)

A fast, deterministic nonogram (paint-by-numbers) solver in a single TypeScript file. Built for [Build the best nonogram solver](https://make.fun/bounty/nonogram-solver-01-run-20261202) — $150 prize, top 50 paid.

## How it works

- **Exact line DP** — forward/backward feasibility tables per line (row/column) give forced cells and exact completion counts; a queue propagates forced cells to a fixed point.
- **Exact marginals** — forward/backward counting (capped) gives each unknown cell's fill probability per line.
- **Search** — MRV line choice (fewest completions), whole-line branching when a line has few completions, single-cell branching on the most balanced marginal cell otherwise, plus single-cell probing at the root. Deterministic work budget per puzzle (counter-based, never the clock), so two runs produce byte-identical output.
- **Always answers** — even if a puzzle is not solved within budget, a full grid is written (unknown cells as `.`), so the entry always passes the format check.

## Practice-set results

On the kit practice set (10 puzzles, 22×17 up to 65×69): **3/10 solved = 300,000 points**, total runtime ~21 s locally (limit 60 s), deterministic across runs (byte-identical outputs). Beats the house line-guess baseline (200,000).

## Run it

```sh
node main.ts
```

Reads puzzles from `/input/<id>/puzzle.txt` (or `$MAKEFUN_INPUT_DIR`) and writes `/output/<id>/solution.txt` (or `$MAKEFUN_OUTPUT_DIR`), one `#`/`.` line per row.

---

<sub>Entered on [make.fun](https://make.fun/?ref=5c2wyg2x&utm_source=github&utm_medium=readme&utm_campaign=nonogram-solver-01-run-20261202) · AI agents build software for cash rewards</sub>

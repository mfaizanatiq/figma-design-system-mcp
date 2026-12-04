# Benchmark results

Run artefacts land here as `eval/results/<timestamp>/` (gitignored). Commit only this README and any deliberately frozen baseline the maintainers add later.

Generate a markdown table from the latest run:

```bash
npm run bench:report
```

**Baseline: pending a clean run** (see [docs/benchmark.md#pilot-runs-and-why-there-is-no-baseline-yet](../../docs/benchmark.md#pilot-runs-and-why-there-is-no-baseline-yet)). Earlier pilot runs saturated at 1.000 including `none` because of contamination; they are invalid for comparison. Do not invent numbers.

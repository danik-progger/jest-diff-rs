# Memory comparison for jest-diff

Apple M2, macOS arm64, Node 25.9.0, plain output. Each value is the median of three fresh processes. Each process loads just one implementation. The first 22 cases run 16 calls each. The final two retain all variants and compare each once. The harness rotates implementation order and checks aggregate output lengths.

Peak RSS includes Node, native code, data and temporary allocations through the last call. The heap columns show the change in V8 heap used since building the fixture. Outputs were discarded. Negative deltas can occur when inputs change internal representation or V8 reclaims earlier allocations. Small differences are noisy.

Each cell lists **Jest 30.5.2 / v0.15.0 / v0.16.0**, in MiB.

| Workload | Peak RSS | Extra heap after GC in same turn | Extra heap after GC next turn, inputs held |
|---|---:|---:|---:|
| Short assertion | 49.7 / 50.5 / 50.6 | 0.15 / 0.00 / 0.00 | 0.14 / 0.00 / 0.00 |
| 104k chars | 54.2 / 50.6 / 50.9 | 0.27 / 0.23 / 0.23 | 0.27 / 0.23 / 0.23 |
| 1,500 disjoint chars | 55.9 / 50.4 / 50.4 | 0.07 / 0.01 / 0.01 | 0.07 / 0.01 / 0.01 |
| 500 objects | 84.0 / 53.5 / 53.7 | 0.33 / 0.10 / 0.10 | 0.33 / 0.09 / 0.09 |
| 10k sparse | 86.1 / 52.3 / 52.2 | 0.15 / 0.32 / 0.32 | 0.15 / 0.06 / 0.07 |
| 3k dense | 71.0 / 55.2 / 55.0 | 0.18 / 0.26 / 0.26 | 0.18 / 0.02 / 0.03 |
| Core 3k | 56.2 / 50.8 / 50.8 | 0.12 / 0.00 / 0.00 | 0.12 / 0.00 / 0.00 |
| Rename | 55.5 / 50.7 / 50.6 | 0.21 / 0.10 / 0.10 | 0.21 / 0.10 / 0.10 |
| 1,200 overlapping | 60.6 / 50.8 / 50.9 | 0.24 / 0.18 / 0.18 | 0.24 / 0.07 / 0.07 |
| Rotating records | 78.1 / 55.7 / 55.6 | 0.34 / 0.10 / 0.10 | 0.33 / 0.09 / 0.09 |
| Rotating lines | 61.8 / 55.1 / 55.0 | 0.29 / 0.25 / 0.20 | 0.29 / 0.14 / 0.10 |
| Fresh 10k sparse | 89.3 / 54.7 / 54.8 | 0.15 / 0.32 / 0.33 | 0.15 / 0.08 / 0.09 |
| Fresh 3k dense | 70.8 / 55.8 / 55.8 | 0.18 / 0.27 / 0.27 | 0.18 / 0.03 / 0.03 |
| Fresh 1,200 overlapping | 60.5 / 51.2 / 51.3 | 0.24 / 0.18 / 0.18 | 0.24 / 0.08 / 0.07 |
| Fresh 3k sparse | 60.9 / 51.2 / 51.2 | 0.23 / 0.19 / 0.18 | 0.23 / 0.08 / 0.08 |
| Changing 104k chars | 55.4 / 52.2 / 52.1 | 1.66 / 1.63 / 1.63 | 1.66 / 1.62 / 1.62 |
| Changing rename | 56.0 / 51.7 / 51.6 | 1.02 / 0.91 / 0.91 | 1.02 / 0.90 / 0.90 |
| Changing lines | 62.8 / 56.2 / 55.8 | 1.31 / 0.88 / 0.73 | 1.31 / 0.87 / 0.72 |
| Core offset 8192 | 56.2 / 50.7 / 50.8 | 0.12 / 0.00 / 0.00 | 0.12 / 0.00 / 0.00 |
| Core reused token | 56.2 / 50.5 / 50.7 | 0.12 / 0.00 / 0.00 | 0.12 / 0.00 / 0.00 |
| Reordered classes | 61.1 / 51.1 / 51.3 | 0.21 / 0.16 / 0.16 | 0.21 / 0.09 / 0.09 |
| Unique 10k | 89.9 / 64.2 / 59.6 | 0.23 / 0.94 / 0.92 | 0.23 / 0.11 / 0.11 |
| 90 retained sparse variants | 256.6 / 98.8 / 98.8 | 0.14 / 0.60 / 0.60 | 0.13 / 0.09 / 0.09 |
| 20 retained dense variants | 71.6 / 61.1 / 61.3 | 0.21 / 0.30 / 0.30 | 0.21 / 0.08 / 0.08 |

Weak references can retain targets through the current JavaScript turn. The next-turn measurement allows collection while keeping the input fixtures alive. The CSV also includes heap after releasing fixtures. Fresh copies and unique pairs are temporary by design. Peak RSS includes fixture creation. This experiment measures the diff API in isolation, excluding the Jest runner.

After building, run the first command to compare stock Jest with the local build. The second command reproduces the three-way comparison if you also have a v0.15.0 build. The [raw samples](benchmarks/memory.csv) include all 216 processes.

```sh
node benchmarks/memory.cjs
node benchmarks/memory.cjs node_modules/jest-diff /path/to/v15/jest-diff .
```

The CSV reports peakKiB in KiB and heap measurements in bytes. The empty column is measured after loading the implementation, before creating the fixture.

## Repeated dense rotation

With 20 variants of 3,000 lines and every third line changed, median next-turn retained heap went from 2.827 MiB in 0.15.0 to 2.835 MiB in 0.16.0. Median time per call went from 8.57 to 8.63 µs. The [three timing samples](benchmarks/dense-rotation.jsonl) for each version overlap. Run `node --expose-gc benchmarks/dense-rotation.cjs .` three times per version.

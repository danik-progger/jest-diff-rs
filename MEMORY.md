# Memory comparison for jest-diff

Apple M2, macOS arm64, Node 25.9.0, plain output. Each value is the median of three fresh processes. Each process loads just one implementation. The first 22 cases run 16 calls each. The final two retain all variants and compare each once. The harness rotates implementation order and checks aggregate output lengths.

Peak RSS includes Node, native code, data and temporary allocations through the last call. The heap columns show the change in V8 heap used since building the fixture. Outputs were discarded. Negative deltas can occur when inputs change internal representation or V8 reclaims earlier allocations. Small differences are noisy.

Each cell lists **Jest 30.5.2 / v0.18.0 / v0.19.0**, in MiB.

| Workload | Peak RSS | Extra heap after GC in same turn | Extra heap after GC next turn, inputs held |
|---|---:|---:|---:|
| Short assertion | 49.7 / 50.5 / 50.8 | 0.15 / 0.00 / 0.00 | 0.14 / 0.00 / 0.00 |
| 104k chars | 54.4 / 50.7 / 51.0 | 0.27 / 0.23 / 0.23 | 0.27 / 0.23 / 0.23 |
| 1,500 disjoint chars | 55.8 / 50.8 / 50.5 | 0.07 / 0.02 / 0.02 | 0.07 / 0.01 / 0.01 |
| 500 objects | 84.2 / 53.6 / 53.8 | 0.33 / 0.10 / 0.10 | 0.33 / 0.10 / 0.10 |
| 10k sparse | 86.5 / 52.5 / 52.4 | 0.15 / 0.32 / 0.33 | 0.15 / 0.07 / 0.10 |
| 3k dense | 70.8 / 55.0 / 55.1 | 0.18 / 0.26 / 0.26 | 0.18 / 0.03 / 0.03 |
| Core 3k | 56.2 / 51.0 / 50.8 | 0.12 / 0.00 / 0.00 | 0.12 / 0.00 / 0.00 |
| Rename | 55.4 / 50.9 / 51.0 | 0.21 / 0.11 / 0.11 | 0.21 / 0.10 / 0.10 |
| 1,200 overlapping | 60.5 / 50.9 / 51.1 | 0.24 / 0.18 / 0.18 | 0.24 / 0.07 / 0.08 |
| Rotating records | 77.9 / 55.7 / 55.6 | 0.34 / 0.10 / 0.10 | 0.33 / 0.09 / 0.09 |
| Rotating lines | 61.7 / 54.8 / 55.0 | 0.29 / 0.20 / 0.22 | 0.29 / 0.10 / 0.12 |
| Fresh 10k sparse | 89.4 / 54.4 / 54.5 | 0.16 / 0.32 / 0.33 | 0.15 / 0.08 / 0.11 |
| Fresh 3k dense | 70.9 / 55.5 / 55.6 | 0.18 / 0.26 / 0.26 | 0.18 / 0.03 / 0.03 |
| Fresh 1,200 overlapping | 60.5 / 51.2 / 51.2 | 0.24 / 0.18 / 0.18 | 0.24 / 0.08 / 0.08 |
| Fresh 3k sparse | 61.0 / 51.2 / 51.3 | 0.23 / 0.18 / 0.19 | 0.23 / 0.07 / 0.09 |
| Changing 104k chars | 55.9 / 52.5 / 52.3 | 1.66 / 1.63 / 1.63 | 1.66 / 1.63 / 1.63 |
| Changing rename | 56.5 / 51.9 / 51.7 | 1.02 / 0.91 / 0.92 | 1.02 / 0.91 / 0.91 |
| Changing lines | 62.9 / 55.6 / 55.4 | 1.31 / 0.73 / 0.75 | 1.31 / 0.72 / 0.74 |
| Core offset 8192 | 56.3 / 51.0 / 50.9 | 0.12 / 0.00 / 0.00 | 0.12 / 0.00 / 0.00 |
| Core reused token | 56.0 / 51.1 / 50.8 | 0.12 / 0.00 / 0.00 | 0.12 / 0.00 / 0.00 |
| Reordered classes | 61.2 / 51.5 / 51.4 | 0.21 / 0.17 / 0.17 | 0.21 / 0.09 / 0.10 |
| Unique 10k | 89.8 / 60.3 / 60.2 | 0.23 / 0.92 / 0.94 | 0.23 / 0.12 / 0.15 |
| 90 retained sparse variants | 256.6 / 98.1 / 98.4 | 0.14 / 0.59 / 0.59 | 0.13 / 0.08 / 0.08 |
| 20 retained dense variants | 71.3 / 60.8 / 60.6 | 0.21 / 0.30 / 0.30 | 0.21 / 0.09 / 0.09 |

Weak references can retain targets through the current JavaScript turn. The next-turn measurement allows collection while keeping the input fixtures alive. The CSV also includes heap after releasing fixtures. Fresh copies and unique pairs are temporary by design. Peak RSS includes fixture creation. This experiment measures the diff API in isolation, excluding the Jest runner.

Run `node benchmarks/memory.cjs` to compare the two current packages after building. To include the previous version, run `node benchmarks/memory.cjs node_modules/jest-diff /path/to/v18/jest-diff .`. The [CSV](benchmarks/memory.csv) reports peak RSS in KiB and heap values in bytes.

## Repeated dense rotation

Repeatedly rotating through 20 dense variants retained **2.833 MiB** in the port and took **7.99 µs** per diff. See [raw samples](benchmarks/dense-rotation.jsonl). Run `node --expose-gc benchmarks/dense-rotation.cjs .` three times per package.

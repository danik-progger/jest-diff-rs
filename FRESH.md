# Fresh inputs with plain and colored output

Jest 30.5.2 and jest-diff-rs 0.19.0 on Apple M2, macOS arm64, Node 25.9.0. Every call changes the text or values. Both implementations receive independently constructed, equivalent inputs. A different input may still allow reuse of matching runs or formatting. These measurements cover diff calls in a running process.

- **Time** is the median of 27 batch averages in microseconds per call. Each of three processes discarded ten warmup pairs, then timed nine batches of ten pairs per workload. Each pair alternated which package went first. The timer excludes input construction and comparison of serialized outputs. All 9,600 pairs matched. Timer overhead matters most for short assertions.
- **Speedup** divides the Jest median by the port median. A value below 1× means the port took longer.
- **Peak RSS** includes Node, native code, input creation and temporary allocations. **Retained heap** is the change in V8 heap after GC on the next event-loop turn, relative to the pre-call baseline. Inputs and outputs are discarded. Memory values are medians of three fresh processes per package and workload after 16 calls. Small differences can reflect allocator behavior.

[Timing batches](benchmarks/fresh-speed.csv) · [Memory samples](benchmarks/fresh-memory.csv) · [Input definitions](benchmarks/fresh.cjs)

## Plain output

| Workload | Jest µs | Port µs | Speedup | Jest peak MiB | Port peak MiB | Jest retained MiB | Port retained MiB |
|---|---:|---:|---:|---:|---:|---:|---:|
| Short assertion | 6.94 | 0.48 | 14.49× | 49.7 | 50.9 | 0.10 | 0.02 |
| Unicode and emoji | 417.61 | 7.18 | 58.17× | 58.7 | 50.7 | 0.29 | 0.04 |
| Long string, middle insertion | 814.67 | 14.56 | 55.94× | 55.8 | 51.8 | 0.06 | 0.05 |
| Repeated text, shifted | 41.79 | 1.67 | 25.01× | 50.7 | 50.8 | 0.06 | 0.03 |
| Small file, 30 lines | 16.61 | 1.26 | 13.15× | 49.6 | 50.8 | 0.09 | 0.04 |
| 2k lines, 20 insertions | 679.40 | 26.40 | 25.74× | 60.7 | 57.6 | 0.21 | 0.09 |
| 2k lines, 100 deletions | 585.62 | 11.02 | 53.14× | 60.3 | 56.0 | 0.14 | 0.07 |
| 1k lines, moved block | 682.79 | 42.40 | 16.10× | 59.8 | 52.1 | 0.21 | 0.10 |
| 1k lines, ambiguous duplicates | 1143.78 | 70.08 | 16.32× | 60.3 | 52.8 | 0.24 | 0.14 |
| 2k lines, control characters | 1137.85 | 68.12 | 16.70× | 63.8 | 57.3 | 0.23 | 0.12 |
| 5k lines, expanded output | 2334.57 | 159.15 | 14.67× | 69.3 | 59.8 | 0.19 | 0.11 |
| 5k lines, compact output | 1850.14 | 41.00 | 45.13× | 69.1 | 60.1 | 0.26 | 0.15 |
| 500 lines, all replaced | 2717.77 | 74.83 | 36.32× | 56.5 | 52.0 | 0.09 | 0.04 |
| 200 nested records | 3654.03 | 104.12 | 35.09× | 71.1 | 55.8 | 0.35 | 0.18 |
| Map with 300 entries | 856.64 | 11.27 | 76.03× | 59.5 | 51.8 | 0.23 | 0.09 |
| Set with 300 entries | 583.21 | 22.25 | 26.22× | 59.2 | 51.7 | 0.20 | 0.10 |

## Color output

| Workload | Jest µs | Port µs | Speedup | Jest peak MiB | Port peak MiB | Jest retained MiB | Port retained MiB |
|---|---:|---:|---:|---:|---:|---:|---:|
| Short assertion | 7.85 | 0.63 | 12.56× | 49.6 | 50.9 | 0.10 | 0.03 |
| Unicode and emoji | 445.75 | 7.75 | 57.55× | 58.8 | 50.9 | 0.30 | 0.05 |
| Long string, middle insertion | 813.27 | 14.78 | 55.01× | 55.5 | 51.8 | 0.06 | 0.05 |
| Repeated text, shifted | 41.90 | 1.37 | 30.66× | 50.5 | 50.7 | 0.06 | 0.03 |
| Small file, 30 lines | 17.56 | 1.51 | 11.61× | 49.8 | 50.7 | 0.09 | 0.04 |
| 2k lines, 20 insertions | 688.07 | 30.09 | 22.87× | 60.5 | 57.8 | 0.22 | 0.10 |
| 2k lines, 100 deletions | 598.58 | 11.71 | 51.12× | 60.7 | 55.9 | 0.14 | 0.08 |
| 1k lines, moved block | 699.36 | 48.98 | 14.28× | 59.9 | 52.2 | 0.22 | 0.10 |
| 1k lines, ambiguous duplicates | 1183.73 | 78.53 | 15.07× | 60.4 | 53.1 | 0.24 | 0.13 |
| 2k lines, control characters | 1147.27 | 77.35 | 14.83× | 61.4 | 56.5 | 0.23 | 0.12 |
| 5k lines, expanded output | 2620.78 | 165.83 | 15.80× | 69.6 | 59.7 | 0.20 | 0.12 |
| 5k lines, compact output | 1873.18 | 38.92 | 48.13× | 69.2 | 59.2 | 0.26 | 0.14 |
| 500 lines, all replaced | 2723.50 | 71.79 | 37.94× | 56.5 | 51.8 | 0.09 | 0.04 |
| 200 nested records | 3580.69 | 104.65 | 34.22× | 71.0 | 56.0 | 0.35 | 0.18 |
| Map with 300 entries | 841.75 | 12.68 | 66.39× | 59.4 | 52.0 | 0.23 | 0.09 |
| Set with 300 entries | 575.45 | 22.82 | 25.21× | 59.3 | 51.9 | 0.20 | 0.10 |

## Reproduce

Build with `npm ci` and `npm run build`. The speed script emits JSON for one process. The memory script runs three trials internally and emits JSON. Run the commands sequentially from the repository root.

```sh
unset NO_COLOR
for run in 1 2 3; do
  for color in 0 1; do
    FORCE_COLOR=$color node benchmarks/fresh.cjs > "speed-$color-$run.json"
  done
done
for color in 0 1; do
  FORCE_COLOR=$color node benchmarks/memory.cjs --fresh > "memory-$color.json"
done
```

Forced color affects formatted output. Raw diff APIs return edit sequences and do not apply colors. The memory CSV records peak RSS in KiB and heap values in bytes.

## Direct comparison with 0.18.0

Each cell reports the median time in microseconds per call. The ratio divides the previous median by the current median. Values below 1× indicate that the new build took longer. These were separate runs using the same fixtures, alternating order and parity checks, with each package taking the baseline slot in turn. [Raw batches](benchmarks/fresh-direct.csv) include three runs per mode and package order.

| Workload | Plain 0.18 | Plain 0.19 | Ratio | Color 0.18 | Color 0.19 | Ratio |
|---|---:|---:|---:|---:|---:|---:|
| Short assertion | 0.458 | 0.454 | 1.01× | 0.587 | 0.587 | 1.00× |
| Unicode and emoji | 8.006 | 7.908 | 1.01× | 8.714 | 8.744 | 1.00× |
| Long string, middle insertion | 25.773 | 21.169 | 1.22× | 25.961 | 19.802 | 1.31× |
| Repeated text, shifted | 1.360 | 1.356 | 1.00× | 1.365 | 1.356 | 1.01× |
| Small file, 30 lines | 1.160 | 1.154 | 1.01× | 1.398 | 1.387 | 1.01× |
| 2k lines, 20 insertions | 31.996 | 29.071 | 1.10× | 44.744 | 31.527 | 1.42× |
| 2k lines, 100 deletions | 20.860 | 11.177 | 1.87× | 25.752 | 11.636 | 2.21× |
| 1k lines, moved block | 41.767 | 42.294 | 0.99× | 50.931 | 49.590 | 1.03× |
| 1k lines, ambiguous duplicates | 77.244 | 72.471 | 1.07× | 107.025 | 79.554 | 1.35× |
| 2k lines, control characters | 90.606 | 66.511 | 1.36× | 105.144 | 80.927 | 1.30× |
| 5k lines, expanded output | 181.694 | 163.671 | 1.11× | 227.558 | 175.300 | 1.30× |
| 5k lines, compact output | 49.940 | 40.508 | 1.23× | 61.260 | 38.815 | 1.58× |
| 500 lines, all replaced | 214.233 | 72.112 | 2.97× | 214.589 | 72.096 | 2.98× |
| 200 nested records | 193.942 | 116.413 | 1.67× | 195.758 | 117.408 | 1.67× |
| Map with 300 entries | 21.456 | 11.646 | 1.84× | 21.744 | 12.065 | 1.80× |
| Set with 300 entries | 36.773 | 22.915 | 1.60× | 37.360 | 22.540 | 1.66× |

## Separate process timings

These eight cases ran in separate Node processes for each package and color mode. After 100 warmup calls, each process recorded the median of 450 individual calls per workload, in table order. Values are medians of three processes in microseconds. The [samples](benchmarks/fresh-isolated.jsonl) include aggregate output lengths. The paired benchmark checks actual outputs.

| Workload | Plain 0.18 | Plain 0.19 | Color 0.18 | Color 0.19 |
|---|---:|---:|---:|---:|
| Short assertion | 0.334 | 0.334 | 0.458 | 0.459 |
| Long string, middle insertion | 17.708 | 15.875 | 18.000 | 15.541 |
| Repeated text, shifted | 1.125 | 1.125 | 1.125 | 1.166 |
| Small file, 30 lines | 1.083 | 1.125 | 1.375 | 1.375 |
| 2k lines, 20 insertions | 27.208 | 23.334 | 37.333 | 26.833 |
| 1k lines, moved block | 37.209 | 36.792 | 45.292 | 43.292 |
| 500 lines, all replaced | 201.167 | 57.042 | 201.708 | 57.416 |
| 200 nested records | 180.584 | 94.541 | 182.042 | 97.792 |

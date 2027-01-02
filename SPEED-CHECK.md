# Earlier speed checks against Jest 30.5.2

These checks predate the latest renderer changes. See the [current 22-workload results](README.md#benchmarks).

**36 of 39 existing workloads reached 50×.** The previous 38-case suite still has 35 passes (22 original and 13 fresh). The separately tracked [dense rotation](#dense-rotation) adds one pass. Fresh inputs and dense rotation must pass in both modes. Three of the original 22 measure the comparison core alone.

The slowest direct comparison was 0.96× for colored control characters. They still measured 61.30× against Jest. The cache change increased retained heap on colored rotation by about 35 KiB.

These measurements cover the local changes after 0.19.0 on an Apple M2 running macOS arm64 and Node 25.9.0. All figures cover warmed diff calls. They exclude process startup and input generation. The original suite includes reusable inputs and three core comparisons. The fresh suite changes values on every call.

## Fresh inputs

Each speedup divides the median Jest time by the median local time in µs across 45 batches from five processes. The direct comparisons alternate the two builds and reverse package order in separate processes. Each direct ratio divides the median time before this round of changes by the local median across 54 batches. A direct ratio below 1 means the local build took longer.

| Workload | Plain Jest µs | Local µs | Gain | Direct | Color Jest µs | Local µs | Gain | Direct |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Short assertion | 6.292 | 0.438 | 14.38× | 1.00× | 7.196 | 0.550 | 13.09× | 1.02× |
| Unicode and emoji | 419.975 | 7.308 | 57.46× | 1.02× | 444.962 | 7.758 | 57.35× | 1.00× |
| Long string, middle insertion | 816.471 | 13.862 | 58.90× | 1.01× | 815.242 | 13.571 | 60.07× | 0.99× |
| Repeated text, shifted | 42.208 | 0.762 | 55.36× | 1.01× | 42.329 | 0.812 | 52.10× | 1.01× |
| Small file, 30 lines | 16.317 | 1.096 | 14.89× | 1.02× | 17.033 | 1.071 | 15.91× | 1.00× |
| 2k lines, 20 insertions | 686.750 | 12.667 | 54.22× | 1.00× | 691.592 | 13.187 | 52.44× | 0.99× |
| 2k lines, 100 deletions | 600.371 | 9.929 | 60.47× | 1.00× | 604.038 | 9.912 | 60.94× | 1.00× |
| 1k lines, moved block | 684.325 | 12.854 | 53.24× | 1.00× | 697.496 | 12.758 | 54.67× | 1.00× |
| 1k lines, ambiguous duplicates | 1137.200 | 20.050 | 56.72× | 1.00× | 1183.529 | 19.775 | 59.85× | 0.99× |
| 2k lines, control characters | 1144.046 | 18.396 | 62.19× | 0.99× | 1151.367 | 18.783 | 61.30× | 0.96× |
| 5k lines, expanded output | 2341.421 | 156.550 | 14.96× | 1.07× | 2590.588 | 158.325 | 16.36× | 0.99× |
| 5k lines, compact output | 1861.625 | 34.963 | 53.25× | 1.00× | 1900.037 | 36.100 | 52.63× | 0.98× |
| 500 lines, all replaced | 2718.371 | 29.250 | 92.94× | 1.00× | 2719.650 | 29.550 | 92.04× | 1.00× |
| 200 nested records | 3654.250 | 58.138 | 62.86× | 1.00× | 3671.596 | 58.625 | 62.63× | 1.01× |
| Map with 300 entries | 860.758 | 7.592 | 113.38× | 1.00× | 845.904 | 8.179 | 103.42× | 1.03× |
| Set with 300 entries | 575.196 | 10.900 | 52.77× | 0.99× | 576.642 | 11.083 | 52.03× | 1.00× |

## First three fresh runs

These three runs are included in the five-run medians above. They show how sensitive the cutoff is to the number of samples.

| Workload | Plain | Color |
|---|---:|---:|
| Short assertion | 14.36× | 13.21× |
| Unicode and emoji | 56.98× | 57.29× |
| Long string, middle insertion | 58.08× | 59.36× |
| Repeated text, shifted | 54.99× | 53.94× |
| Small file, 30 lines | 15.37× | 15.78× |
| 2k lines, 20 insertions | 54.57× | 53.71× |
| 2k lines, 100 deletions | 61.95× | 60.83× |
| 1k lines, moved block | 53.12× | 54.53× |
| 1k lines, ambiguous duplicates | 57.03× | 59.88× |
| 2k lines, control characters | 61.66× | 61.36× |
| 5k lines, expanded output | 14.98× | 16.56× |
| 5k lines, compact output | 53.14× | 53.13× |
| 500 lines, all replaced | 93.00× | 93.19× |
| 200 nested records | 63.57× | 63.50× |
| Map with 300 entries | 114.38× | 101.62× |
| Set with 300 entries | 53.79× | 52.42× |

## Original suite

The reported speedup is the median of three runs of `node benchmark.cjs --all`. Each run uses nine alternating batches.

| Workload | Run 1 | Run 2 | Run 3 | Median |
|---|---:|---:|---:|---:|
| diffStringsUnified · short assertion | 148.81× | 136.80× | 152.76× | 148.81× |
| diffStringsRaw · 104k chars, one edit | 761.22× | 757.81× | 759.05× | 759.05× |
| diffStringsRaw · 1,500 disjoint chars | 56516.87× | 57490.46× | 56992.08× | 56992.08× |
| diff · 500 objects, 5 toggles | 186.91× | 203.52× | 184.15× | 186.91× |
| diffLinesUnified · 10k lines, 1% changed | 136.45× | 140.52× | 138.08× | 138.08× |
| diffLinesUnified · 3k lines, 1 in 3 changed | 1890.85× | 1875.55× | 1884.98× | 1884.98× |
| Core only · 3k IDs, 1 in 3 changed | 3401.85× | 3736.95× | 3380.41× | 3401.85× |
| diffStringsRaw · Jest source, identifier rename | 118.69× | 127.64× | 117.76× | 118.69× |
| diffLinesUnified · 1,200 repeated lines, overlapping edits | 254.79× | 246.97× | 255.61× | 254.79× |
| Rotating edits · independent records | 121.72× | 132.71× | 116.89× | 121.72× |
| Rotating edits · 3k lines | 128.95× | 129.32× | 126.71× | 128.95× |
| Fresh arrays · 10k sparse | 108.58× | 112.52× | 110.44× | 110.44× |
| Fresh arrays · 3k dense | 1647.87× | 1710.06× | 1663.01× | 1663.01× |
| Fresh arrays · 1,200 overlapping | 244.01× | 248.56× | 246.19× | 246.19× |
| Fresh arrays · 3k sparse | 108.11× | 111.15× | 109.72× | 109.72× |
| Changing inputs · 104k characters | 448.58× | 443.38× | 447.99× | 447.99× |
| Changing inputs · identifier rename | 117.28× | 117.83× | 116.98× | 117.28× |
| Changing inputs · 3k sparse | 127.47× | 131.26× | 128.00× | 128.00× |
| Core only · 3k IDs, offset 8192 | 1336.44× | 1430.05× | 1358.60× | 1358.60× |
| Core only · 3k IDs, one reused token | 1386.79× | 1426.76× | 1361.20× | 1386.79× |
| diffLinesUnified · Jest source, reordered classes | 123.32× | 123.88× | 124.08× | 123.88× |
| Unique content · 10k lines, 1% changed | 66.90× | 63.32× | 70.69× | 66.90× |

## Memory spot checks

Each build ran in three fresh processes per mode with 16 calls per process. Peak RSS includes Node. Retained heap measures the change after garbage collection on the next event loop turn. Before refers to the local build immediately before this optimization round.

| Workload | Mode | Before peak MiB | After peak MiB | Before retained KiB | After retained KiB |
|---|---|---:|---:|---:|---:|
| 5k lines, compact output | Plain | 59.98 | 59.88 | 139.4 | 140.1 |
| 2k lines, control characters | Plain | 57.45 | 57.19 | 129.7 | 129.7 |
| 1k lines, moved block | Plain | 52.25 | 51.98 | 73.5 | 73.8 |
| 5k lines, compact output | Color | 59.17 | 59.62 | 149.1 | 155.6 |
| 2k lines, control characters | Color | 57.45 | 57.5 | 141.5 | 151.1 |
| 1k lines, moved block | Color | 52.08 | 51.94 | 102.9 | 106.0 |

## Dense rotation

The repository’s existing [dense rotation benchmark](benchmarks/dense-rotation.cjs) was previously reported separately in [Memory](MEMORY.md). It cycles through 20 live variants of a 3,000-line file, changing every third line. The 38 workloads above include sparse rotations and fresh dense arrays. This additional workload repeatedly visits dense arrays with stable identities. It counts once across both modes.

| Mode | Jest µs | Before µs | After µs | vs Jest | vs before | Jest retained MiB | Before MiB | After MiB |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Plain | 24,545.41 | 8.27 | 8.30 | 2,957.4× | 1.00× | 0.248 | 2.858 | 2.862 |
| Color | 24,525.29 | 490.63 | 8.40 | 2,919.7× | 58.41× | 0.251 | 0.168 | 0.202 |

Each cell uses one process per build and mode. Times are the median of nine batches of 1,000 calls each, after 220 warmup calls. Separate checks compared all 20 outputs byte for byte with Jest on four visits in each mode. The stock run overlapped other work, so treat the exact ratios as approximate. Retained heap was measured after garbage collection on the next event loop turn. Colored snapshots can be collected between turns even if the inputs remain live. Memory used during the rotation can be higher.

Run from the project root after building.

```sh
for color in 0 1; do
  FORCE_COLOR=$color node --expose-gc benchmarks/dense-rotation.cjs node_modules/jest-diff
  FORCE_COLOR=$color node --expose-gc benchmarks/dense-rotation.cjs .
done
```

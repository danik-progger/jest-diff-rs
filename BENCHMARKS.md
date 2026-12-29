# Version 0.16.0 measurements

Three runs against Jest 30.5.2 and one against version 0.15.0. All use plain output. See [workloads and cache behavior](README.md#benchmarks).

## Jest 30.5.2, run 1

v25.9.0 darwin arm64 Apple M2 jest-diff 30.5.2
Median ms/call across 9 alternating batches. Speedup = baseline / port.

| Workload | Baseline | Port | Speedup |
|---|---:|---:|---:|
| diffStringsUnified · short assertion | 0.00322 | 0.00003 | 112.84× |
| diffStringsRaw · 104k chars, one edit | 0.28344 | 0.00037 | 764.51× |
| diffStringsRaw · 1,500 disjoint chars | 18.38467 | 0.00026 | 69442.41× |
| diff · 500 objects, 5 toggles | 5.96713 | 0.03196 | 186.73× |
| diffLinesUnified · 10k lines, 1% changed | 3.71577 | 0.02903 | 128.02× |
| diffLinesUnified · 3k lines, 1 in 3 changed | 23.79521 | 0.01422 | 1673.66× |
| Core only · 3k IDs, 1 in 3 changed | 18.53929 | 0.00565 | 3283.70× |
| diffStringsRaw · Jest source, identifier rename | 0.59061 | 0.00503 | 117.53× |
| diffLinesUnified · 1,200 repeated lines, overlapping edits | 2.72919 | 0.01139 | 239.60× |
| Rotating edits · independent records | 5.90137 | 0.04749 | 124.25× |
| Rotating edits · 3k lines | 1.18534 | 0.00929 | 127.62× |
| Fresh arrays · 10k sparse | 3.79122 | 0.03333 | 113.76× |
| Fresh arrays · 3k dense | 24.77471 | 0.01535 | 1614.05× |
| Fresh arrays · 1,200 overlapping | 2.73711 | 0.01177 | 232.56× |
| Fresh arrays · 3k sparse | 1.17489 | 0.01046 | 112.30× |
| Changing inputs · 104k characters | 0.73125 | 0.00166 | 441.81× |
| Changing inputs · identifier rename | 0.59697 | 0.00511 | 116.79× |
| Changing inputs · 3k sparse | 1.17116 | 0.00905 | 129.37× |
| Core only · 3k IDs, offset 8192 | 20.13329 | 0.01453 | 1386.04× |
| Core only · 3k IDs, one reused token | 20.30342 | 0.01452 | 1398.11× |
| diffLinesUnified · Jest source, reordered classes | 0.58379 | 0.00495 | 117.93× |
| Unique content · 10k lines, 1% changed | 4.16442 | 0.06990 | 59.58× |

## Jest 30.5.2, run 2

v25.9.0 darwin arm64 Apple M2 jest-diff 30.5.2
Median ms/call across 9 alternating batches. Speedup = baseline / port.

| Workload | Baseline | Port | Speedup |
|---|---:|---:|---:|
| diffStringsUnified · short assertion | 0.00323 | 0.00003 | 116.92× |
| diffStringsRaw · 104k chars, one edit | 0.28582 | 0.00037 | 764.28× |
| diffStringsRaw · 1,500 disjoint chars | 18.24087 | 0.00026 | 68937.02× |
| diff · 500 objects, 5 toggles | 6.24640 | 0.03209 | 194.64× |
| diffLinesUnified · 10k lines, 1% changed | 3.63774 | 0.02949 | 123.36× |
| diffLinesUnified · 3k lines, 1 in 3 changed | 23.85425 | 0.01418 | 1682.61× |
| Core only · 3k IDs, 1 in 3 changed | 18.69917 | 0.00588 | 3178.87× |
| diffStringsRaw · Jest source, identifier rename | 0.59055 | 0.00505 | 116.97× |
| diffLinesUnified · 1,200 repeated lines, overlapping edits | 2.76106 | 0.01146 | 240.83× |
| Rotating edits · independent records | 5.78000 | 0.04691 | 123.22× |
| Rotating edits · 3k lines | 1.13981 | 0.00927 | 123.01× |
| Fresh arrays · 10k sparse | 3.66869 | 0.03350 | 109.53× |
| Fresh arrays · 3k dense | 24.65133 | 0.01541 | 1599.59× |
| Fresh arrays · 1,200 overlapping | 2.74223 | 0.01184 | 231.61× |
| Fresh arrays · 3k sparse | 1.11676 | 0.01065 | 104.88× |
| Changing inputs · 104k characters | 0.73523 | 0.00164 | 449.38× |
| Changing inputs · identifier rename | 0.59506 | 0.00516 | 115.22× |
| Changing inputs · 3k sparse | 1.13332 | 0.00908 | 124.77× |
| Core only · 3k IDs, offset 8192 | 20.17179 | 0.01458 | 1383.15× |
| Core only · 3k IDs, one reused token | 20.18346 | 0.01454 | 1388.36× |
| diffLinesUnified · Jest source, reordered classes | 0.57661 | 0.00498 | 115.79× |
| Unique content · 10k lines, 1% changed | 3.98927 | 0.07384 | 54.03× |

## Jest 30.5.2, run 3

v25.9.0 darwin arm64 Apple M2 jest-diff 30.5.2
Median ms/call across 9 alternating batches. Speedup = baseline / port.

| Workload | Baseline | Port | Speedup |
|---|---:|---:|---:|
| diffStringsUnified · short assertion | 0.00323 | 0.00003 | 118.90× |
| diffStringsRaw · 104k chars, one edit | 0.28264 | 0.00037 | 764.65× |
| diffStringsRaw · 1,500 disjoint chars | 18.27188 | 0.00026 | 69110.80× |
| diff · 500 objects, 5 toggles | 6.30596 | 0.03204 | 196.80× |
| diffLinesUnified · 10k lines, 1% changed | 3.69300 | 0.02975 | 124.12× |
| diffLinesUnified · 3k lines, 1 in 3 changed | 23.50588 | 0.01431 | 1642.07× |
| Core only · 3k IDs, 1 in 3 changed | 18.61754 | 0.00572 | 3257.66× |
| diffStringsRaw · Jest source, identifier rename | 0.64521 | 0.00508 | 126.90× |
| diffLinesUnified · 1,200 repeated lines, overlapping edits | 2.81568 | 0.01179 | 238.87× |
| Rotating edits · independent records | 5.76087 | 0.04758 | 121.09× |
| Rotating edits · 3k lines | 1.16359 | 0.00965 | 120.52× |
| Fresh arrays · 10k sparse | 3.56891 | 0.03323 | 107.40× |
| Fresh arrays · 3k dense | 24.85242 | 0.01585 | 1568.19× |
| Fresh arrays · 1,200 overlapping | 2.72400 | 0.01158 | 235.15× |
| Fresh arrays · 3k sparse | 1.13852 | 0.01087 | 104.75× |
| Changing inputs · 104k characters | 0.72894 | 0.00173 | 421.27× |
| Changing inputs · identifier rename | 0.61234 | 0.00533 | 114.88× |
| Changing inputs · 3k sparse | 1.10127 | 0.00898 | 122.68× |
| Core only · 3k IDs, offset 8192 | 20.02183 | 0.01469 | 1363.31× |
| Core only · 3k IDs, one reused token | 20.00550 | 0.01452 | 1377.80× |
| diffLinesUnified · Jest source, reordered classes | 0.56861 | 0.00497 | 114.38× |
| Unique content · 10k lines, 1% changed | 3.96804 | 0.06883 | 57.65× |

## Direct comparison with jest-diff-rs 0.15.0

v25.9.0 darwin arm64 Apple M2 jest-diff-rs 0.15.0
Median ms/call across 9 alternating batches. Speedup = baseline / port.

| Workload | Baseline | Port | Speedup |
|---|---:|---:|---:|
| diffStringsUnified · short assertion | 0.00002 | 0.00003 | 0.53× |
| diffStringsRaw · 104k chars, one edit | 0.00037 | 0.00037 | 1.00× |
| diffStringsRaw · 1,500 disjoint chars | 0.00026 | 0.00026 | 1.00× |
| diff · 500 objects, 5 toggles | 0.03103 | 0.03074 | 1.01× |
| diffLinesUnified · 10k lines, 1% changed | 0.02894 | 0.02883 | 1.00× |
| diffLinesUnified · 3k lines, 1 in 3 changed | 0.01396 | 0.01396 | 1.00× |
| Core only · 3k IDs, 1 in 3 changed | 0.00609 | 0.00604 | 1.01× |
| diffStringsRaw · Jest source, identifier rename | 0.00514 | 0.00508 | 1.01× |
| diffLinesUnified · 1,200 repeated lines, overlapping edits | 0.01127 | 0.01131 | 1.00× |
| Rotating edits · independent records | 0.04621 | 0.04618 | 1.00× |
| Rotating edits · 3k lines | 0.00921 | 0.00921 | 1.00× |
| Fresh arrays · 10k sparse | 0.03254 | 0.03258 | 1.00× |
| Fresh arrays · 3k dense | 0.01526 | 0.01549 | 0.99× |
| Fresh arrays · 1,200 overlapping | 0.01156 | 0.01154 | 1.00× |
| Fresh arrays · 3k sparse | 0.01053 | 0.01052 | 1.00× |
| Changing inputs · 104k characters | 0.00162 | 0.00161 | 1.00× |
| Changing inputs · identifier rename | 0.00516 | 0.00510 | 1.01× |
| Changing inputs · 3k sparse | 0.00898 | 0.00896 | 1.00× |
| Core only · 3k IDs, offset 8192 | 0.01436 | 0.01443 | 0.99× |
| Core only · 3k IDs, one reused token | 0.01437 | 0.01433 | 1.00× |
| diffLinesUnified · Jest source, reordered classes | 0.00490 | 0.00491 | 1.00× |
| Unique content · 10k lines, 1% changed | 0.11750 | 0.07818 | 1.50× |

## Interpreting the direct comparison

The short assertion code is unchanged. The same-process test favors the first implementation on this workload. Three isolated runs against Jest gave 108.62×, 121.29× and 111.43× for 0.15.0 and 112.83×, 119.59× and 113.12× for 0.16.0.

For unique content, 0.16.0 took 69.90 µs per call at the median of the three runs against Jest. A 100× result would require 39.89 µs at the median Jest time. The direct comparison with 0.15.0 measured 117.50 µs versus 78.18 µs. Both implementations receive the same input strings in alternating order, so V8 can change their internal representation before the second call.

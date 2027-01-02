# Version 0.19.0 measurements

Three runs against Jest 30.5.2 and two direct comparisons with version 0.18.0. All use plain output. See [workloads and cache behavior](README.md#benchmarks).

## Jest 30.5.2, run 1

v25.9.0 darwin arm64 Apple M2 jest-diff 30.5.2
Median ms/call across 9 alternating batches. Speedup = baseline / port.

| Workload | Baseline | Port | Speedup |
|---|---:|---:|---:|
| diffStringsUnified · short assertion | 0.00322 | 0.00003 | 108.58× |
| diffStringsRaw · 104k chars, one edit | 0.28479 | 0.00037 | 778.02× |
| diffStringsRaw · 1,500 disjoint chars | 18.20450 | 0.00026 | 68987.86× |
| diff · 500 objects, 5 toggles | 5.92865 | 0.03105 | 190.96× |
| diffLinesUnified · 10k lines, 1% changed | 3.58595 | 0.02587 | 138.60× |
| diffLinesUnified · 3k lines, 1 in 3 changed | 23.87188 | 0.01380 | 1730.27× |
| Core only · 3k IDs, 1 in 3 changed | 19.11383 | 0.00598 | 3198.73× |
| diffStringsRaw · Jest source, identifier rename | 0.62378 | 0.00535 | 116.57× |
| diffLinesUnified · 1,200 repeated lines, overlapping edits | 2.83602 | 0.01102 | 257.29× |
| Rotating edits · independent records | 5.58899 | 0.04675 | 119.56× |
| Rotating edits · 3k lines | 1.17007 | 0.00902 | 129.72× |
| Fresh arrays · 10k sparse | 3.71647 | 0.03306 | 112.42× |
| Fresh arrays · 3k dense | 25.20813 | 0.01585 | 1590.29× |
| Fresh arrays · 1,200 overlapping | 2.83054 | 0.01154 | 245.24× |
| Fresh arrays · 3k sparse | 1.15308 | 0.01035 | 111.38× |
| Changing inputs · 104k characters | 0.73204 | 0.00165 | 443.52× |
| Changing inputs · identifier rename | 0.59195 | 0.00511 | 115.73× |
| Changing inputs · 3k sparse | 1.12298 | 0.00857 | 130.99× |
| Core only · 3k IDs, offset 8192 | 20.17217 | 0.01506 | 1339.71× |
| Core only · 3k IDs, one reused token | 20.09171 | 0.01447 | 1388.51× |
| diffLinesUnified · Jest source, reordered classes | 0.57856 | 0.00460 | 125.84× |
| Unique content · 10k lines, 1% changed | 4.07223 | 0.07477 | 54.47× |

## Jest 30.5.2, run 2

v25.9.0 darwin arm64 Apple M2 jest-diff 30.5.2
Median ms/call across 9 alternating batches. Speedup = baseline / port.

| Workload | Baseline | Port | Speedup |
|---|---:|---:|---:|
| diffStringsUnified · short assertion | 0.00328 | 0.00003 | 114.94× |
| diffStringsRaw · 104k chars, one edit | 0.28702 | 0.00038 | 758.74× |
| diffStringsRaw · 1,500 disjoint chars | 18.55313 | 0.00027 | 68920.62× |
| diff · 500 objects, 5 toggles | 5.97333 | 0.03071 | 194.52× |
| diffLinesUnified · 10k lines, 1% changed | 3.58047 | 0.02587 | 138.41× |
| diffLinesUnified · 3k lines, 1 in 3 changed | 23.41354 | 0.01356 | 1726.20× |
| Core only · 3k IDs, 1 in 3 changed | 18.48100 | 0.00619 | 2985.98× |
| diffStringsRaw · Jest source, identifier rename | 0.58808 | 0.00498 | 118.03× |
| diffLinesUnified · 1,200 repeated lines, overlapping edits | 2.72598 | 0.01084 | 251.54× |
| Rotating edits · independent records | 5.50146 | 0.04617 | 119.15× |
| Rotating edits · 3k lines | 1.13736 | 0.00883 | 128.81× |
| Fresh arrays · 10k sparse | 3.58391 | 0.03227 | 111.07× |
| Fresh arrays · 3k dense | 24.70113 | 0.01485 | 1663.76× |
| Fresh arrays · 1,200 overlapping | 2.72907 | 0.01111 | 245.66× |
| Fresh arrays · 3k sparse | 1.13789 | 0.01020 | 111.56× |
| Changing inputs · 104k characters | 0.73293 | 0.00160 | 457.25× |
| Changing inputs · identifier rename | 0.60263 | 0.00518 | 116.23× |
| Changing inputs · 3k sparse | 1.11972 | 0.00860 | 130.21× |
| Core only · 3k IDs, offset 8192 | 20.08575 | 0.01452 | 1383.10× |
| Core only · 3k IDs, one reused token | 20.09146 | 0.01464 | 1372.32× |
| diffLinesUnified · Jest source, reordered classes | 0.57117 | 0.00454 | 125.87× |
| Unique content · 10k lines, 1% changed | 3.90927 | 0.07293 | 53.60× |

## Jest 30.5.2, run 3

v25.9.0 darwin arm64 Apple M2 jest-diff 30.5.2
Median ms/call across 9 alternating batches. Speedup = baseline / port.

| Workload | Baseline | Port | Speedup |
|---|---:|---:|---:|
| diffStringsUnified · short assertion | 0.00319 | 0.00003 | 107.13× |
| diffStringsRaw · 104k chars, one edit | 0.28401 | 0.00037 | 767.53× |
| diffStringsRaw · 1,500 disjoint chars | 18.15954 | 0.00026 | 69073.11× |
| diff · 500 objects, 5 toggles | 5.85224 | 0.03078 | 190.14× |
| diffLinesUnified · 10k lines, 1% changed | 3.57925 | 0.02588 | 138.31× |
| diffLinesUnified · 3k lines, 1 in 3 changed | 24.88629 | 0.01393 | 1787.00× |
| Core only · 3k IDs, 1 in 3 changed | 18.53842 | 0.00608 | 3046.98× |
| diffStringsRaw · Jest source, identifier rename | 0.58972 | 0.00502 | 117.56× |
| diffLinesUnified · 1,200 repeated lines, overlapping edits | 2.72825 | 0.01067 | 255.69× |
| Rotating edits · independent records | 5.36011 | 0.04608 | 116.33× |
| Rotating edits · 3k lines | 1.14342 | 0.00887 | 128.85× |
| Fresh arrays · 10k sparse | 3.56260 | 0.03191 | 111.65× |
| Fresh arrays · 3k dense | 24.75717 | 0.01493 | 1658.26× |
| Fresh arrays · 1,200 overlapping | 2.72362 | 0.01107 | 245.99× |
| Fresh arrays · 3k sparse | 1.15151 | 0.01014 | 113.56× |
| Changing inputs · 104k characters | 0.73972 | 0.00162 | 455.47× |
| Changing inputs · identifier rename | 0.59905 | 0.00513 | 116.78× |
| Changing inputs · 3k sparse | 1.12113 | 0.00858 | 130.65× |
| Core only · 3k IDs, offset 8192 | 20.15687 | 0.01473 | 1368.35× |
| Core only · 3k IDs, one reused token | 20.15975 | 0.01469 | 1372.32× |
| diffLinesUnified · Jest source, reordered classes | 0.56958 | 0.00450 | 126.47× |
| Unique content · 10k lines, 1% changed | 3.90093 | 0.07275 | 53.62× |

## Direct comparison with jest-diff-rs 0.18.0

v25.9.0 darwin arm64 Apple M2 jest-diff-rs 0.18.0
Median ms/call across 9 alternating batches. Speedup = baseline / port.

| Workload | Baseline | Port | Speedup |
|---|---:|---:|---:|
| diffStringsUnified · short assertion | 0.00002 | 0.00003 | 0.50× |
| diffStringsRaw · 104k chars, one edit | 0.00037 | 0.00037 | 1.01× |
| diffStringsRaw · 1,500 disjoint chars | 0.00027 | 0.00026 | 1.01× |
| diff · 500 objects, 5 toggles | 0.03091 | 0.03089 | 1.00× |
| diffLinesUnified · 10k lines, 1% changed | 0.02894 | 0.02593 | 1.12× |
| diffLinesUnified · 3k lines, 1 in 3 changed | 0.01366 | 0.01366 | 1.00× |
| Core only · 3k IDs, 1 in 3 changed | 0.00568 | 0.00567 | 1.00× |
| diffStringsRaw · Jest source, identifier rename | 0.00513 | 0.00510 | 1.01× |
| diffLinesUnified · 1,200 repeated lines, overlapping edits | 0.01073 | 0.01059 | 1.01× |
| Rotating edits · independent records | 0.04601 | 0.04572 | 1.01× |
| Rotating edits · 3k lines | 0.00891 | 0.00892 | 1.00× |
| Fresh arrays · 10k sparse | 0.03227 | 0.03240 | 1.00× |
| Fresh arrays · 3k dense | 0.01480 | 0.01476 | 1.00× |
| Fresh arrays · 1,200 overlapping | 0.01098 | 0.01102 | 1.00× |
| Fresh arrays · 3k sparse | 0.01013 | 0.01015 | 1.00× |
| Changing inputs · 104k characters | 0.00162 | 0.00161 | 1.01× |
| Changing inputs · identifier rename | 0.00512 | 0.00512 | 1.00× |
| Changing inputs · 3k sparse | 0.00855 | 0.00853 | 1.00× |
| Core only · 3k IDs, offset 8192 | 0.01442 | 0.01445 | 1.00× |
| Core only · 3k IDs, one reused token | 0.01440 | 0.01443 | 1.00× |
| diffLinesUnified · Jest source, reordered classes | 0.00450 | 0.00451 | 1.00× |
| Unique content · 10k lines, 1% changed | 0.08353 | 0.07749 | 1.08× |

## Short assertion timing

The direct comparison in one process is sensitive to execution order. The median of three separate runs against Jest was 112.06× for 0.18.0 and 121.00× for 0.19.0. The [fresh-input report](FRESH.md) measures changing assertions separately.

## Reversed package order

This run puts 0.19.0 in the baseline column and 0.18.0 in the port column. A ratio below 1× here favors 0.19.0. Compare the repeated short assertion with the separate-process timings above.

v25.9.0 darwin arm64 Apple M2 jest-diff-rs 0.19.0
Median ms/call across 9 alternating batches. Speedup = baseline / port.

| Workload | Baseline | Port | Speedup |
|---|---:|---:|---:|
| diffStringsUnified · short assertion | 0.00001 | 0.00003 | 0.55× |
| diffStringsRaw · 104k chars, one edit | 0.00037 | 0.00037 | 1.00× |
| diffStringsRaw · 1,500 disjoint chars | 0.00027 | 0.00027 | 1.00× |
| diff · 500 objects, 5 toggles | 0.03071 | 0.03082 | 1.00× |
| diffLinesUnified · 10k lines, 1% changed | 0.02608 | 0.02898 | 0.90× |
| diffLinesUnified · 3k lines, 1 in 3 changed | 0.01365 | 0.01367 | 1.00× |
| Core only · 3k IDs, 1 in 3 changed | 0.00568 | 0.00563 | 1.01× |
| diffStringsRaw · Jest source, identifier rename | 0.00510 | 0.00505 | 1.01× |
| diffLinesUnified · 1,200 repeated lines, overlapping edits | 0.01088 | 0.01077 | 1.01× |
| Rotating edits · independent records | 0.04624 | 0.04589 | 1.01× |
| Rotating edits · 3k lines | 0.00889 | 0.00889 | 1.00× |
| Fresh arrays · 10k sparse | 0.03225 | 0.03215 | 1.00× |
| Fresh arrays · 3k dense | 0.01472 | 0.01485 | 0.99× |
| Fresh arrays · 1,200 overlapping | 0.01105 | 0.01117 | 0.99× |
| Fresh arrays · 3k sparse | 0.01012 | 0.01009 | 1.00× |
| Changing inputs · 104k characters | 0.00164 | 0.00163 | 1.00× |
| Changing inputs · identifier rename | 0.00517 | 0.00511 | 1.01× |
| Changing inputs · 3k sparse | 0.00859 | 0.00860 | 1.00× |
| Core only · 3k IDs, offset 8192 | 0.01437 | 0.01443 | 1.00× |
| Core only · 3k IDs, one reused token | 0.01438 | 0.01438 | 1.00× |
| diffLinesUnified · Jest source, reordered classes | 0.00452 | 0.00451 | 1.00× |
| Unique content · 10k lines, 1% changed | 0.07630 | 0.08399 | 0.91× |

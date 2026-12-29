# When the search can skip ambiguous paths

## Unique substitutions

[`unique_substitutions`](src/shortcuts.rs) checks equal-length inputs after the cheaper tests fail. Suppose every mismatched token in A is absent from B. The equal positions already give a common subsequence of maximum length, since no other A position can match. The only question is whether those positions can match different B indices.

For each gap between equal runs, check whether it contains either neighboring matched token in B. If an alignment moved any match earlier, the first such match would have to land in the gap immediately before it. If it moved any match later, the last such match would have to land in the gap immediately after it. Excluding both possibilities proves uniqueness, even if a token recurs farther away. The same proof works with A and B exchanged.

The check takes linear time. The membership table uses the low 16 bits of each token. Collisions can reject an input and send it to Myers, but cannot produce a false match.

## Why the local search needs only five diagonals

[`local_paths`](src/shortcuts.rs) checks two equal-length sequences A and B. Every occurrence of a given token in A has the same index modulo some period `p ≥ 4`. If A has no repeats, any such period works. Each B index `j` maps to an A index `f(j)` at most one position away where the tokens match. The increments of `f` are 0, 1 or 2.

Add sentinel matches at −1 and n, mapping each sentinel to itself. For any common subsequence, define `r = (i − f(j)) / p` at each matched pair `(i, j)`. This is an integer by the period condition. Between consecutive matches, let `s` count the positive increments of `f`. Since the matched A indices increase,

    1 ≤ Δi = Δf + p Δr ≤ 2s + p Δr.

Thus `s + Δr ≥ 1`, with strict inequality for `s ≥ 2`. Summing across all intervals cancels the changes in `r` because both sentinels have `r = 0`. The number of intervals is therefore at most the total number of positive increments. Taking one match per constant run of `f` reaches that bound.

Every longest common subsequence must attain equality in every interval. Hence `s ≤ 1`, `Δr ≥ 0` and `r` stays zero. Each match is within one position of the main diagonal, and at most one A index is skipped between consecutive matches. Even when deletions and insertions occur in different orders, the path stays within diagonals −2 through 2. This keeps all optimal paths available for Jest’s tie-breaking.

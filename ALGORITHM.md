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

## Shortcuts for line diffs

[Line comparison](js/lines/edits.cjs) uses four checks before invoking a general search.

- **Sparse replacements.** With k unequal positions, the equal positions give a subsequence of length n − k. Any equally good alignment can skip at most k positions on either side. A replacement at index i can therefore match only within k positions of i. If no replacement can match and a deleted line cannot replace either neighboring match, the equal positions are forced. The scan keeps two adjacent length masks, including the deletions at both endpoints. It records only insertions with a possible length match in those spans. If every gap is at least k and the list is empty, no insertion can match. Otherwise, when k² ≤ n, the local search checks the recorded insertions and both ends of any shorter gap, examining at most 2n + k candidates. Denser inputs use the length masks and exact set lookup.
- **Insertions and deletions.** Jest consumes the common prefix and suffix, which fixes a single contiguous gap. For multiple gaps a greedy forward scan embeds the remaining shorter sequence at its earliest positions. If a skipped line could replace the preceding match, the reverse scan could choose a later position. Rejecting those cases makes the earliest and latest embeddings identical. A skipped line containing a control character or backslash goes through the regular escaping path.
- **Moved blocks.** Trim the equal ends as Jest does. If the interior consists of two blocks in reversed order with no shared lines, a common subsequence can use only one block. When the lengths differ, the longer block must match in full. If the initial check fails, Jest resolves any ties. The optional native check confirms disjointness with a bounded table. Hash collisions and exhausted probes fall back to an exact set lookup.
- **Escaping.** Each escaped control character introduces a backslash. With no literal backslashes, escaping is injective. For sparse replacements it is enough to check the inserted lines and the windows of radius k around them in the original. Only those lines can match a replacement or exchange places with a deleted line in an optimal alignment. For a changed line free of backslashes, any different raw spelling of the same escaped text must replace at least one control with a longer literal escape. This lets the scan skip shorter and equal-length candidates after checking raw equality. Otherwise the comparison checks for possible collisions before using raw line identities.

### Rechecking a moved block

For a repeated layout AB → BA, let A have k lines and B have more than k. The adapter verifies both blocks and both unchanged ends in full. Matching B gives a subsequence of length |B|, so a competing alignment can skip at most k lines per side. Its first match must use one of the first k + 1 lines on the right. If none of those lines occur in A, the left side must skip all of A. Every line of B on the left must then match. If the last line of B is absent from A, the right side must match all of B in order. This proves uniqueness even when the middle of B contains lines from A.

The native check requires printable, nonempty lines without backslashes in A, the checked boundaries of B and all visible context. Escaping cannot alter these comparisons. The formatter retains one template of separators and reads the current lines on every call. It limits reuse to 65,536 lines with at most 1,024 moved lines.

## Repeated lines and shifted strings

When lines appear periodic, the adapter checks every line length against the corresponding position in the first period. It then compares the full joined text with itself shifted by one period. Matching lengths protect the line boundaries. Only after both checks succeed can later copies use the first period’s strings. The temporary string is limited to 65,536 UTF-16 units.

For compact output with equal line widths, one layout records the token order from the original Myers alignment. Each received line points to a matching position in the expected input. JavaScript checks each received reference. The V8 helper checks line widths as it copies the expected lines into a temporary buffer of at most 65,536 bytes. It checks the full period and the distinctness of the first period’s printable lines. Those checks preserve the exact token sequences, including ambiguous ties. The renderer fills repeated fragments with the new strings. The layout is bounded to 4,096 lines, 16 tokens and 32 distinct fragments.

For one-byte strings of 33 to 8,192 units, the optional V8 helper checks rotations by up to eight units using the same first and last match proof. It verifies the entire overlap and the rotated tail on every call. Other inputs use the JavaScript and Rust comparison paths. The result contains fresh, mutable Diff objects.

For long strings with one insertion, the previous run coordinates suggest a split. With one-byte strings the V8 helper uses a temporary copy of the expected text capped at 128 KiB. The received text supplies the three output slices. Larger or two-byte inputs use JavaScript comparisons. The adapter checks the prefix, suffix and first mismatch again. If the last character of the insertion equals the last character of the prefix, semantic cleanup can move the boundary, so the ordinary cleanup path handles that case.

## Expanded output

After verifying isolated substitutions and printable lines, the renderer joins each run of nonempty common lines with one separator. It combines the closing style, newline and opening style. Blank lines interrupt a run so they receive neither padding nor ANSI codes. The first and last lines need no extra newline.

## Compact output

Small patches use a template built by the ordinary renderer. The single-patch and character highlight renderers copy the template into a private ArrayBuffer once when the layout is created. The buffer holds only formatting bytes and layout metadata. Small files retain one layout per edit position, at most 63. Reuse requires the same file length and color mode. Each separator starts with its byte length, so the native formatter can copy Chalk’s escape sequences without inspecting them as input. For a single substitution in small packed arrays, the cached template starts with the edit position and context width. JavaScript verifies that the candidate lines differ. The native renderer compares every other pair by identity, including hidden lines, and emits the replacement immediately after the deletion. A miss returns to JavaScript for value comparisons. For plain lines of at least 16 bytes, the final 16-byte check overlaps the previous block when the length is uneven. The escaping path scans the tail byte by byte to locate the first control character. The formatter checks every input line and falls back if the template exceeds 512 bytes or the patch exceeds 4,096 bytes.

For sparse replacements, the optional V8 helper checks adjacent lines while scanning the visible context for printable text. Each deleted line appears between its original neighbors when context is positive. The helper carries the last line across buffer boundaries. A duplicate anywhere in the scan triggers an exact check at the edited positions.

When the same disjoint replacements recur with default compact options, the renderer keeps one layout of at most 128 edits. The native helper checks every separator length when it copies the template into a private buffer. On each call the renderer gathers fresh lines in output order and marks deletions so the native check can skip the insertion when comparing the next neighbor. The number of controls and backslashes in the output must equal the count in the separators. Any extra byte outside printable ASCII, backslash, blank line, duplicate neighbor or wide string sends the input through the regular checks. The template is limited to 32 KiB and the output buffer to 64 KiB. For outputs of at least 32 KiB, the helper trims the allocation and transfers it to V8 as an external string. Each result owns its bytes until garbage collection.

For separated insertions and deletions, the formatter remembers one layout with at most 128 runs and 2,048 visible lines. It rechecks the positions, context, direction, color and visible text on every call. For multiple gaps it verifies the common runs directly, including hidden lines. Every skipped line must differ from both neighboring tokens. This proves that the earliest and latest embeddings coincide. The native check rejects visible controls and backslashes that could otherwise change the match after escaping. Sparse replacements containing controls use up to 128 patch templates and fall back to the regular renderer for overlapping context or unsupported strings. When a layout repeats, the helper compares the escaped deletion with its original neighbors while filling the patch. It rejects literal backslashes in the insertion. JavaScript rejects matching lines and longer lines within the search radius before reusing a layout. The regular comparison resolves any possible escape collisions.

For nested records, shared rows outside the visible context still contribute to the patch coordinates. The formatter validates and counts their lines without building display strings. It keeps enough complete rows around each change to cover both the requested context and the search radius for competing matches. If the number of substitutions exceeds that radius, Jest handles the comparison.

## Raw replacements and collections

When line comparison finds no common run, the raw result contains one deletion per expected line followed by one insertion per received line. On supported V8 builds, the adapter can clone a private two-field Diff object for each operation. Each clone has independent indexed properties. The helper limits batches to 65,536 objects. Larger results and builds without the helper use JavaScript allocation.

For a single added or removed string in a Set, the rank of that string determines the patch coordinates. The renderer reuses the opening and closing style codes for common keys. Keys containing an escape byte go through Chalk so embedded ANSI sequences are handled correctly. The native scan counts smaller keys and keeps only the nearest keys on each side. For one-byte strings, unsigned byte order agrees with UTF-16 ordering. The scan falls back to JavaScript for two-byte keys, newlines, quotes and backslashes, and when the keys plus a second copy of the changed key exceed 16 KiB. The formatter includes the opening and closing braces only when they fall inside the context window.

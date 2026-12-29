use crate::prefix_len;

// On success, every optimal path stays in diagonals −2 through 2. See ../ALGORITHM.md.
pub(super) fn local_paths<T: Eq + Copy + Into<u32>>(a: &[T], b: &[T]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let mut seen = [usize::MAX; 256];
    // The gcd of repeat distances can only shrink on hash collisions.
    let mut period = 0;
    let mut prev = 0;
    for (i, &v) in a.iter().enumerate() {
        let previous = &mut seen[v.into() as usize & 255];
        if *previous == usize::MAX {
            *previous = i;
        } else {
            let mut d = i - *previous;
            *previous = i;
            while d != 0 {
                (period, d) = (d, period % d);
            }
            if period < 4 {
                return false;
            }
        }
        let pos = if b[i] == v {
            i + 1
        } else if a.get(i + 1) == Some(&b[i]) {
            i + 2
        } else if i > 0 && a[i - 1] == b[i] {
            i
        } else {
            return false;
        };
        if pos.wrapping_sub(prev) > 2 {
            return false;
        }
        prev = pos;
    }
    true
}

// Each isolated A[i] → A[i+1] edit deletes A[i] and keeps one of two copies of A[i+1].
fn select_copies(
    edits: &mut [(usize, bool)],
    lo: usize,
    hi: usize,
    left: i8,
    right: i8,
    swap: bool,
) {
    // A full pair alone matches the last copy by suffix trimming.
    if hi - lo <= 2 {
        return;
    }
    let swap = if left == right { swap } else { right > left };
    let mid = (lo + hi) / 2;
    let shifted = &mut edits[mid / 2].1;
    if mid.is_multiple_of(2) {
        // Both searches prefer insertion. The final pair already lost its second copy to suffix trimming.
        *shifted = swap && hi > mid + 2;
        select_copies(edits, lo, mid, left, 0, swap);
        select_copies(edits, mid + 1, hi, if swap { 1 } else { -1 }, right, swap);
    } else {
        // Forward reaches farther via the first copy. Reverse has already matched the second.
        *shifted = (hi - lo) % 2 == 1;
        let cut = if *shifted || !swap { 1 } else { -1 };
        select_copies(edits, lo, mid, left, cut, swap);
        select_copies(edits, mid + 1, hi, 0, right, swap);
    }
}

pub(super) fn duplicate_runs<T: Eq>(
    a: &[T],
    b: &[T],
    reverse: bool,
    mut emit: impl FnMut(usize, usize, usize),
) -> bool {
    let mut edits = Vec::new();
    for (i, (v, w)) in a.iter().zip(b).enumerate() {
        if v == w {
            continue;
        }
        if a.get(i + 1) != Some(w) || edits.last().is_some_and(|&(prev, _)| i < prev + 3) {
            return false;
        }
        edits.push((i, false));
    }
    let end = edits.len() * 2;
    select_copies(&mut edits, 0, end, 0, 0, reverse);
    let mut start = 0;
    for (i, shifted) in edits {
        emit(i - start, start, start);
        if shifted {
            emit(1, i + usize::from(!reverse), i + usize::from(reverse));
        }
        start = i + 1 + usize::from(shifted);
    }
    emit(a.len() - start, start, start);
    true
}

// Once one-sided tokens are removed, identical sequences have only one
// maximum alignment. Hash collisions only make the check more conservative.
#[inline(never)]
pub(super) fn forced_matches<T: Eq + Copy + Into<u32>>(
    a: &[T],
    b: &[T],
    mut emit: impl FnMut(usize, usize, usize),
) -> bool {
    // Both first symbols survive filtering, so the unequal heads cannot align.
    if a[..a.len().min(128)].contains(&b[0]) && b[..b.len().min(128)].contains(&a[0]) {
        return false;
    }
    // Uniform runs can be rejected with two vectorizable scans.
    if a[1] == a[0]
        && a.chunks(32)
            .all(|chunk| chunk == &[a[0]; 32][..chunk.len()])
        && !b.contains(&a[0])
    {
        return true;
    }
    let size = (a.len() + b.len()).min(65536).next_power_of_two();
    let slot = |t: T| t.into() as usize & (size - 1);
    let mut sides = vec![0u8; size];

    for (&v, &w) in a.iter().zip(b) {
        if v == w {
            sides[slot(v)] = 3;
        } else {
            sides[slot(v)] |= 1;
            sides[slot(w)] |= 2;
        }
    }
    for &v in &b[a.len()..] {
        sides[slot(v)] |= 2;
    }

    let (mut i, mut j) = (0, 0);
    // A shared token at a mismatch could match at a different offset.
    if a.len() == b.len() {
        let mut start = 0;
        for (k, (&x, &y)) in a.iter().zip(b).enumerate() {
            if x != y {
                if k > start {
                    emit(k - start, start, start);
                }
                start = k;
                if sides[slot(x)] == 3 || sides[slot(y)] == 3 {
                    break;
                }
                start += 1;
            }
        }
        i = start;
        j = start;
    }
    loop {
        while i < a.len() && sides[slot(a[i])] == 1 {
            i += 1;
        }
        while j < b.len() && sides[slot(b[j])] == 2 {
            j += 1;
        }
        if i == a.len() || j == b.len() {
            return i == a.len() && j == b.len();
        }
        let n = a[i..]
            .iter()
            .zip(&b[j..])
            .take_while(|(x, y)| x == y)
            .count();
        if n == 0 {
            return false;
        }
        emit(n, i, j);
        i += n;
        j += n;
    }
}

// A mismatch can reuse a distant token if no optimal alignment can reach it.
pub(super) fn unique_substitutions<T: Eq + Copy + Into<u32>>(
    a: &[T],
    b: &[T],
    mut emit: impl FnMut(usize, usize, usize),
) -> bool {
    if a.len() != b.len() {
        return false;
    }
    // Collisions can only reject a candidate. Keep the table bounded for sparse IDs.
    let mut changed = vec![false; 65536];
    let slot = |t: T| t.into() as u16 as usize;
    for (left, right) in [(a, b), (b, a)] {
        for (&x, &y) in left.iter().zip(right) {
            if x != y {
                changed[slot(x)] = true;
            }
        }
        if right.iter().any(|&v| changed[slot(v)]) {
            changed.fill(false);
            continue;
        }
        // Every equal position must match. Check both extremes of each possible shift.
        let mut i = 0;
        while i < left.len() {
            let start = i;
            while i < left.len() && left[i] != right[i] {
                i += 1;
            }
            let gap = &right[start..i];
            if (start > 0 && gap.contains(&left[start - 1]))
                || (i < left.len() && gap.contains(&left[i]))
            {
                return false;
            }
            if i == left.len() {
                break;
            }
            let n = prefix_len(&left[i..], &right[i..]);
            emit(n, i, i);
            i += n;
        }
        return true;
    }
    false
}

// Balanced endpoints anchor the run. Collisions can only mark extra endpoints as surplus.
pub(super) fn repeated_replacement<T: Eq + Copy + Into<u32>>(
    a: &[T],
    b: &[T],
    mut emit: impl FnMut(usize, usize, usize),
) -> bool {
    let Some(next) = a.get(1) else {
        return false;
    };
    let Some(gap) = b.iter().take(32).position(|v| v == next) else {
        return false;
    };
    if gap == 0 || b[..gap].contains(&a[0]) {
        return false;
    }
    let slot = |v: T| v.into() as usize & 255;
    let mut surplus = [false; 256];
    surplus[slot(a[0])] = true;
    for &v in &b[..gap] {
        surplus[slot(v)] = true;
    }
    let (mut i, mut j) = (0, 0);
    while i < a.len() {
        if a[i] != a[0] || !b[j..].starts_with(&b[..gap]) {
            return false;
        }
        i += 1;
        j += gap;
        if i == a.len() {
            break;
        }
        let n = prefix_len(&a[i..], &b[j..]);
        if n == 0 || surplus[slot(a[i])] || surplus[slot(a[i + n - 1])] {
            return false;
        }
        emit(n, i, j);
        i += n;
        j += n;
    }
    j == b.len()
}

// Reaching the histogram bound forces all balanced buckets to match in order.
// Compare actual tokens too, since distinct tokens can share a bucket.
pub(super) fn anchored_matches<T: Eq + Copy + Into<u32>>(
    a: &[T],
    b: &[T],
    mut emit: impl FnMut(usize, usize, usize),
) -> bool {
    let slot = |t: T| t.into() as usize & 255;
    let mut counts = [0i64; 256];
    for &v in a {
        counts[slot(v)] += 1;
    }
    for &v in b {
        counts[slot(v)] -= 1;
    }
    let (mut i, mut j) = (0, 0);
    loop {
        while i < a.len() && counts[slot(a[i])] > 0 {
            i += 1;
        }
        while j < b.len() && counts[slot(b[j])] < 0 {
            j += 1;
        }
        if i == a.len() || j == b.len() {
            return i == a.len() && j == b.len();
        }
        if counts[slot(a[i])] != 0 || a[i] != b[j] {
            return false;
        }
        let n = prefix_len(&a[i..], &b[j..]);
        if counts[slot(a[i + n - 1])] != 0 {
            return false;
        }
        emit(n, i, j);
        i += n;
        j += n;
    }
}

use crate::myers::{matches, scan};
use crate::shortcuts::{
    anchored_matches, forced_matches, local_paths, repeated_replacement, unique_substitutions,
};

#[test]
fn distant_reuse_and_colliding_ids_have_unique_alignments() {
    let a: Vec<u32> = (0..3000).collect();
    for (offset, first) in [(8192, 8192), (3000, 2)] {
        let mut b: Vec<_> = a
            .iter()
            .map(|&x| if x % 3 == 0 { x + offset } else { x })
            .collect();
        b[0] = first;
        for (left, right) in [(&a, &b), (&b, &a)] {
            let mut runs = Vec::new();
            assert!(unique_substitutions(left, right, |n, x, y| {
                runs.extend([n as u32, x as u32, y as u32]);
            }));
            let mut full = Vec::new();
            scan::<_, false>(left, right, 0, 0, false, 1, &mut full);
            assert_eq!(runs, full);
            assert_eq!(matches(left, right), full);
        }
    }
}

#[test]
fn substitutions_reject_shifts_across_a_gap_in_either_direction() {
    let a = [1u32, 2, 3, 4];
    for b in [[1, 5, 1, 4], [1, 4, 5, 4], [1, 65538, 5, 4]] {
        assert!(!unique_substitutions(&a, &b, |_, _, _| {}));
    }
}

#[test]
fn one_sided_filter_preserves_repeated_matches_and_handles_collisions() {
    let mut a = vec![1u32; 160];
    let mut b = vec![2u32; 160];
    assert!(matches(&a, &b).is_empty());
    a[24..30].fill(3);
    b[55..61].fill(3);
    assert_eq!(matches(&a, &b), [6, 24, 55]);
    b[90] = 513; // Same table slot as 1, so the fast path must fall back.
    assert_eq!(matches(&a, &b), [6, 24, 55]);
}

#[test]
fn overlapping_heads_fall_back_and_uniform_inputs_keep_interior_matches() {
    let a = [1u16; 128];
    let mut b = [2u16; 128];
    b[40] = 1;
    let runs = matches(&a, &b);
    assert_eq!(runs.len(), 3);
    assert_eq!(runs[0], 1);
    assert_eq!(runs[2], 40);
    let mut c = a;
    c[24] = 2;
    assert!(!forced_matches(&c, &b, |_, _, _| unreachable!()));
}

#[test]
fn aligned_replacements_can_transition_to_shifted_matches() {
    let mut a = vec![1u32; 163];
    let mut b = vec![2u32; 163];
    a[4..8].fill(3);
    b[4..8].fill(3);
    a[12..21].fill(4);
    b[13..22].fill(4);
    assert_eq!(matches(&a, &b), [4, 4, 4, 9, 12, 13]);
    a.fill(1);
    a[161] = 4;
    b.fill(2);
    b[88] = 4;
    assert_eq!(matches(&a, &b), [1, 161, 88]);
}

#[test]
fn rejected_runs_leave_the_prefix_and_suffix_intact() {
    let a: Vec<u32> = (0..100).collect();
    let mut b = a.clone();
    b[1] = 101;
    b.swap(83, 84);
    let mut tentative = Vec::new();
    assert!(!forced_matches(&a[1..85], &b[1..85], |len, x, y| {
        tentative.push((len, x, y))
    }));
    assert_eq!(tentative, [(81, 1, 1)]);
    let mut full = Vec::new();
    scan::<_, false>(&a, &b, 0, 0, false, 1, &mut full);
    assert_eq!(matches(&a, &b), full);
}

#[test]
fn local_band_preserves_ambiguous_ties() {
    for period in 4..12 {
        let a: Vec<u32> = (0..183).map(|i| i % period).collect();
        let mut b = a.clone();
        for i in (2..181).step_by(3) {
            b[i] = if i % 2 == 0 { a[i + 1] } else { a[i - 1] };
        }
        assert!(local_paths(&a, &b));
        for (x, y) in [(&a, &b), (&b, &a)] {
            let mut full = Vec::new();
            // Nonzero lower bound bypasses all shortcuts.
            scan::<_, false>(x, y, 0, 0, false, 1, &mut full);
            assert_eq!(matches(x, y), full);
        }
        b[20] = a[22];
        assert!(!local_paths(&a, &b));
    }
}

#[test]
fn balanced_anchors_accept_renames_and_reject_ambiguous_boundaries() {
    let a: Vec<u16> = "aId left aId".encode_utf16().collect();
    let b: Vec<u16> = "leftId left leftId".encode_utf16().collect();
    let mut runs = Vec::new();
    assert!(anchored_matches(&a, &b, |n, i, j| runs.push((n, i, j))));
    assert_eq!(runs, [(8, 1, 4), (2, 10, 16)]);
    assert!(!anchored_matches(
        &[1u16, 2, 2, 3],
        &[4, 2, 3],
        |_, _, _| {}
    ));
}

#[test]
fn isolated_duplicates_match_general_myers_in_both_directions() {
    for n in 20..80 {
        let a: Vec<u32> = (0..n * 5).map(|i| i % 9).collect();
        let mut b = a.clone();
        for i in 0..n as usize {
            let at = 5 * i + (i % 3);
            b[at] = a[at + 1];
        }
        for (x, y) in [(&a, &b), (&b, &a)] {
            let mut full = Vec::new();
            scan::<_, false>(x, y, 0, 0, false, 1, &mut full);
            assert_eq!(matches(x, y), full);
        }
    }
}

#[test]
fn repeated_substitution_requires_balanced_anchors() {
    let a: Vec<u16> = "xKey(x)".encode_utf16().collect();
    let b: Vec<u16> = "longKey(long)".encode_utf16().collect();
    let mut runs = Vec::new();
    assert!(repeated_replacement(&a, &b, |n, i, j| runs.push((n, i, j))));
    assert_eq!(runs, [(4, 1, 4), (1, 6, 12)]);
    assert!(!repeated_replacement(
        &[1u16, 2, 3, 1],
        &[3, 2, 3, 3],
        |_, _, _| {}
    ));
}

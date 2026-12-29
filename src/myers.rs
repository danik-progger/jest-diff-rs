// Adapted from @jest/diff-sequences 30.5.0 (MIT, see LICENSE).
use crate::prefix_len;
use crate::shortcuts::{
    anchored_matches, duplicate_runs, forced_matches, local_paths, repeated_replacement,
    unique_substitutions,
};

struct Edit {
    x: usize,
    y: usize,
    delete: bool,
    before: usize,
    after: usize,
}

// Each frontier stores distance travelled in a, indexed by deletion count.
// Reverse paths use the same coordinates measured from the opposite corner.
fn middle<T: Eq, const LOCAL: bool>(a: &[T], b: &[T], known: usize, offset: isize) -> Edit {
    let (m, n) = (a.len(), b.len());
    let delta = n - m;
    // At most three adjacent entries are live, so four slots suffice.
    let mut ring = [[0usize; 4]; 2];
    let slot = |i: usize| if LOCAL { i & 3 } else { i };
    let mut paths = if LOCAL {
        [Vec::new(), Vec::new()]
    } else {
        [vec![0usize; 16], vec![0usize; 16]]
    };
    let mut limits = [m, m];
    for total in 1..=m + n {
        let side = total % 2;
        let forward = side == 1;
        let d = total.div_ceil(2);
        let overlap = total >= known.max(delta) && total % 2 == delta % 2;
        // Keep the absolute diagonal offset + 2*i - d in [-2,2].
        let origin = if forward {
            offset
        } else {
            delta as isize - offset
        };
        let center = d as isize - origin;
        let start = if LOCAL {
            ((center - 2).max(0) as usize).div_ceil(2)
        } else {
            0
        };
        let last = if LOCAL {
            d.min((center + 2) as usize / 2)
        } else {
            d
        };
        let mut prev = if start > 0 {
            ring[side][slot(start - 1)]
        } else {
            0
        };
        if !LOCAL && paths[side].len() <= d && d <= limits[side] {
            paths[side].push(0);
        }
        for i in start..=last.min(limits[side]) {
            let entry = if LOCAL {
                &mut ring[side][slot(i)]
            } else {
                &mut paths[side][i]
            };
            let old = *entry;
            // Jest visits insertions first and prefers deletion on equal reach.
            let delete = i != 0
                && (!LOCAL || center != (2 * i + 2) as isize)
                && (i == d || (LOCAL && 2 * i == (center + 2) as usize) || prev >= old);
            let x = if delete { prev + 1 } else { old };
            if !overlap && delete && x > m {
                limits[side] = i - 1;
                break;
            }
            let y = x + d - 2 * i;
            let mut end = x;
            let mut j = y;
            while end < m && j < n {
                let equal = if forward {
                    a[end] == b[j]
                } else {
                    a[m - 1 - end] == b[n - 1 - j]
                };
                if !equal {
                    break;
                }
                end += 1;
                j += 1;
            }
            prev = old;
            *entry = end;
            if !overlap || i > (total - delta) / 2 {
                continue;
            }
            let other = (total - delta) / 2 - i;
            if other > (total - d).min(limits[1 - side])
                || end
                    + (if LOCAL {
                        ring[1 - side][slot(other)]
                    } else {
                        paths[1 - side][other]
                    })
                    < m
            {
                continue;
            }
            return if forward {
                Edit {
                    x: x - usize::from(delete),
                    y: y - usize::from(!delete),
                    delete,
                    before: d - 1,
                    after: d - 1,
                }
            } else {
                Edit {
                    x: m - x,
                    y: n - y,
                    delete,
                    before: d,
                    after: d - 1,
                }
            };
        }
    }
    unreachable!("edit paths must meet")
}

pub(super) fn scan<T: Eq + Copy + Into<u32>, const LOCAL: bool>(
    a: &[T],
    b: &[T],
    ax: usize,
    by: usize,
    swap: bool,
    known: usize,
    out: &mut Vec<u32>,
) {
    if a.is_empty() || b.is_empty() || known == a.len() + b.len() {
        return;
    }
    if a.len() > b.len() {
        return scan::<_, LOCAL>(b, a, by, ax, !swap, known, out);
    }
    let emit = |out: &mut Vec<u32>, len: usize, x: usize, y: usize| {
        if len > 0 {
            let (x, y) = ((ax + x) as u32, (by + y) as u32);
            out.extend(if swap {
                [len as u32, y, x]
            } else {
                [len as u32, x, y]
            });
        }
    };
    let prefix = prefix_len(a, b);
    emit(out, prefix, 0, 0);
    let mut end = 0;
    while prefix + end + 32 <= a.len()
        && a[a.len() - end - 32..a.len() - end] == b[b.len() - end - 32..b.len() - end]
    {
        end += 32;
    }
    let suffix = end
        + a[prefix..a.len() - end]
            .iter()
            .rev()
            .zip(b[prefix..b.len() - end].iter().rev())
            .take_while(|(x, y)| x == y)
            .count();
    let (m, n) = (a.len() - suffix, b.len() - suffix);
    if !LOCAL && known == 0 && m - prefix >= 64 {
        let checkpoint = out.len();
        let finish = |accepted: bool, out: &mut Vec<u32>| {
            if accepted {
                emit(out, suffix, m, n);
            } else {
                out.truncate(checkpoint);
            }
            accepted
        };
        let (left, right) = (&a[prefix..m], &b[prefix..n]);
        let forced = forced_matches(left, right, |len, x, y| {
            emit(out, len, x + prefix, y + prefix)
        });
        if finish(forced, out) {
            return;
        }
        let reverse = !local_paths(a, b);
        if !reverse || local_paths(b, a) {
            let (x, y) = if reverse { (b, a) } else { (a, b) };
            if duplicate_runs(&x[prefix..], &y[prefix..], reverse, |len, i, j| {
                emit(out, len, i + prefix, j + prefix);
            }) {
                return;
            }
            scan::<_, true>(left, right, ax + prefix, by + prefix, swap, 0, out);
            emit(out, suffix, m, n);
            return;
        }
        if left.len() >= 512 {
            let repeated = repeated_replacement(left, right, |len, x, y| {
                emit(out, len, x + prefix, y + prefix)
            });
            if finish(repeated, out) {
                return;
            }
            let anchored = anchored_matches(left, right, |len, x, y| {
                emit(out, len, x + prefix, y + prefix)
            });
            if finish(anchored, out) {
                return;
            }
            let unique = unique_substitutions(left, right, |len, x, y| {
                emit(out, len, x + prefix, y + prefix)
            });
            if finish(unique, out) {
                return;
            }
        }
    }
    if prefix < m {
        let e = middle::<_, LOCAL>(
            &a[prefix..m],
            &b[prefix..n],
            known,
            ax as isize - by as isize,
        );
        let (x, y) = (prefix + e.x, prefix + e.y);
        scan::<_, LOCAL>(
            &a[prefix..x],
            &b[prefix..y],
            ax + prefix,
            by + prefix,
            swap,
            e.before,
            out,
        );
        let (x, y) = (x + usize::from(e.delete), y + usize::from(!e.delete));
        scan::<_, LOCAL>(&a[x..m], &b[y..n], ax + x, by + y, swap, e.after, out);
    }
    emit(out, suffix, m, n);
}

pub(super) fn matches<T: Eq + Copy + Into<u32>>(a: &[T], b: &[T]) -> Vec<u32> {
    let mut out = Vec::new();
    scan::<_, false>(a, b, 0, 0, false, 0, &mut out);
    out
}

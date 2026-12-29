mod bindings;
mod myers;
mod shortcuts;
#[cfg(test)]
mod tests;

pub use bindings::{ranges, string_ranges};

#[inline]
fn prefix_len<T: Eq>(a: &[T], b: &[T]) -> usize {
    let mut n = 0;
    while n + 32 <= a.len().min(b.len()) && a[n..n + 32] == b[n..n + 32] {
        n += 32;
    }
    n + a[n..]
        .iter()
        .zip(&b[n..])
        .take_while(|(x, y)| x == y)
        .count()
}

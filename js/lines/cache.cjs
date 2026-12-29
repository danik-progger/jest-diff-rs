'use strict';

const MAX_CACHED_LINES = 65_536;
const MAX_RENDERED_UNITS = 4_194_304;
const PARTS_PER_BLOCK = 32;

// All scratch entries validate their inputs before reuse, including across array identities.
let scratch;
let snapshots = new WeakMap();
let remainingLines = MAX_CACHED_LINES;
let remainingUnits = MAX_RENDERED_UNITS;

function contextFor(n) {
  if (n > MAX_CACHED_LINES) return null;
  const cache = scratch?.deref();
  if (cache?.length === n) return cache;
  const buffers = {
    length: n,
    ids: undefined,
    latest: undefined,
  };
  if (cache) return Object.assign(cache, buffers);
  scratch = new WeakRef(buffers);
  return buffers;
}

function rememberHunks(cache, received, snapshot) {
  // Consecutive calls can use the weak workspace. Index a snapshot only on a return visit.
  const previous = cache.latest;
  cache.latest = snapshot;
  if (!snapshots.has(received)) {
    snapshots.set(received, null);
    return;
  }
  let units = snapshot.hunks.length - 1;
  for (const part of snapshot.hunks) units += part.length;
  if (units > MAX_RENDERED_UNITS) {
    snapshots.delete(received);
    return;
  }
  if (snapshot.a.length > remainingLines || units > remainingUnits) {
    snapshots = new WeakMap();
    remainingLines = MAX_CACHED_LINES;
    remainingUnits = MAX_RENDERED_UNITS;
  }
  remainingLines -= snapshot.a.length;
  remainingUnits -= units;
  // Rotations often share one expected array. Only share its private copy after validation.
  if (previous && snapshot.a.every((line, i) => line === previous.a[i])) {
    snapshot.a = previous.a;
  }
  // Flatten chains of fragments once the snapshot qualifies for reuse.
  if (snapshot.hunks.length > 1) {
    const parts = snapshot.hunks;
    const blocks = [];
    for (let i = 0; i < parts.length; i += PARTS_PER_BLOCK) {
      blocks.push(parts.slice(i, i + PARTS_PER_BLOCK).join('\n'));
    }
    snapshot.hunks = blocks;
  }
  snapshots.set(received, snapshot);
}

// A hidden edit can change the alignment even when every visible line still matches.
function sameLines(a, b, previous) {
  const {a: left, b: right} = previous;
  const n = a.length;
  let i = 0;
  for (; i + 8 <= n; i += 8) {
    if (b[i] !== right[i] || b[i + 1] !== right[i + 1] ||
        b[i + 2] !== right[i + 2] || b[i + 3] !== right[i + 3] ||
        b[i + 4] !== right[i + 4] || b[i + 5] !== right[i + 5] ||
        b[i + 6] !== right[i + 6] || b[i + 7] !== right[i + 7] ||
        a[i] !== left[i] || a[i + 1] !== left[i + 1] ||
        a[i + 2] !== left[i + 2] || a[i + 3] !== left[i + 3] ||
        a[i + 4] !== left[i + 4] || a[i + 5] !== left[i + 5] ||
        a[i + 6] !== left[i + 6] || a[i + 7] !== left[i + 7]) return false;
  }
  for (; i < n; i++) if (b[i] !== right[i] || a[i] !== left[i]) return false;
  return true;
}

// Callers pass packed arrays or copies with indexed getters already evaluated.
function snapshot(a, b, received = b) {
  const saved = snapshots.get(received) || scratch?.deref()?.latest;
  if (saved && saved.a.length === a.length && sameLines(a, b, saved)) return saved;
}

module.exports = {contextFor, rememberHunks, snapshot};

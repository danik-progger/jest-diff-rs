'use strict';

const MAX_CACHED_LINES = 65_536;
const MAX_RENDERED_UNITS = 4_194_304;
const PARTS_PER_BLOCK = 32;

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
    first: undefined,
    ids: undefined,
    latest: undefined,
    colored: undefined,
  };
  if (cache) return Object.assign(cache, buffers);
  scratch = new WeakRef(buffers);
  return buffers;
}

function rememberHunks(cache, received, snapshot) {
  cache.first = snapshot.a[0];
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
    cache.colored?.delete(received);
    return;
  }
  if (snapshot.a.length > remainingLines || units > remainingUnits) {
    snapshots = new WeakMap();
    cache.colored = undefined;
    remainingLines = MAX_CACHED_LINES;
    remainingUnits = MAX_RENDERED_UNITS;
  }
  remainingLines -= snapshot.a.length;
  remainingUnits -= units;
  // Rotations often share one expected array. Only share its private copy after validation.
  if (previous && snapshot.a.every((line, i) => line === previous.a[i])) {
    snapshot.a = previous.a;
  }
  // Joining fragments in blocks limits concatenation work on cache hits.
  if (snapshot.hunks.length > 1) {
    const parts = snapshot.hunks;
    const blocks = [];
    for (let i = 0; i < parts.length; i += PARTS_PER_BLOCK) {
      blocks.push(parts.slice(i, i + PARTS_PER_BLOCK).join('\n'));
    }
    snapshot.hunks = blocks;
  }
  // The weak workspace lets GC reclaim colored blocks while callers still hold their inputs.
  if (snapshot.color) {
    cache.colored ??= new WeakMap();
    cache.colored.set(received, snapshot);
    snapshots.set(received, null);
  } else {
    cache.colored?.delete(received);
    snapshots.set(received, snapshot);
  }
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
  const cache = scratch?.deref();
  const saved = snapshots.get(received) || cache?.colored?.get(received) || cache?.latest;
  if (saved && saved.a.length === a.length && sameLines(a, b, saved)) return saved;
}

// Skip two array copies while fresh arrays keep arriving with unrelated content.
function skipSnapshot(a, b) {
  const cache = scratch?.deref();
  if (cache?.length !== a.length || snapshots.has(b) || typeof a[0] !== 'string' ||
      cache.first === a[0]) return false;
  cache.first = a[0];
  snapshots.set(b, null);
  return true;
}

module.exports = {contextFor, rememberHunks, snapshot, skipSnapshot};

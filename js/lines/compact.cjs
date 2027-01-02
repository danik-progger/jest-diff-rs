'use strict';

const {contextFor, rememberHunks} = require('./cache.cjs');
const {plainDistinctNeighbors} = require('../shapes.cjs');
const {
  singleEdit,
  isolatedEdits,
  safeEdits,
  unambiguousControls,
  subsequence,
  alignLines,
} = require('./edits.cjs');
const {renderWindow, repeatGaps, escapedPatches, renderHunks, renderEdits, renderAlignment} = require('./render.cjs');

const MAX_CACHED_CONTEXT = 8;

// Bound temporary references and leave dense spans to the regular renderer.
function plainContext(a, b, edits, context) {
  const size = edits.length * (2 * context + 2);
  if (!plainDistinctNeighbors || !context || size > 4096 || size > a.length) return;

  const visible = new Array(size);
  let n = 0;
  for (let k = 0; k < edits.length; k++) {
    const i = edits[k];
    visible[n++] = b[i];
    const end = Math.min(a.length, i + context + 1);
    for (let j = Math.max(0, i - context); j < end; j++) visible[n++] = a[j];
  }
  visible.length = n;
  // Each deleted line and its neighbors are consecutive in the visible slice.
  return plainDistinctNeighbors(visible);
}

// Render only the visible spans. Other styles use Jest's full formatter.
module.exports = function compact(
  a,
  b,
  options,
  {defaults, standardCompact, annotation},
  {escape, received, positions, saved, direct},
) {
  if (
    (options.expand && !received) ||
    (options !== standardCompact &&
      Object.keys(defaults).some(
        k =>
          k !== 'expand' &&
          k !== 'contextLines' &&
          k !== 'includeChangeCounts' &&
          k !== 'omitAnnotationLines' &&
          options[k] !== defaults[k],
      ))
  )
    return;
  const color = defaults.changeColor.level !== 0;
  if (a.length !== b.length) {
    if (options.expand) return;
    let rendered = escape && repeatGaps(a, b, options, color);
    if (!rendered) {
      const matches = subsequence(a, b);
      if (!matches) return;
      rendered = renderAlignment(a, b, matches, options, color, escape);
    }
    const {parts} = rendered;
    const common = Math.min(a.length, b.length);
    return renderHunks(annotation(options, {a: a.length - common, b: b.length - common}), parts);
  }
  if (!options.expand && saved && saved.color === color && saved.context === options.contextLines) {
    const count = saved.count;
    return renderHunks(annotation(options, {a: count, b: count}), saved.hunks);
  }
  const cache = options.expand || direct || !received || a.length < 64 ? null : contextFor(a.length);
  let plain, parts;
  const context = options.contextLines;
  function checkContext(changes) {
    if (!options.expand) {
      if (direct && options === standardCompact) {
        parts = renderWindow(a, b, changes, options, color);
      }
      plain = !!parts || plainContext(a, b, changes, context);
      return plain;
    }
    // False means printable with duplicates. Undefined includes blank lines and controls.
    const distinct = plainDistinctNeighbors?.(a);
    plain = distinct !== undefined;
    return distinct;
  }
  const at = !positions && a.length < 64 ? singleEdit(a, b) : -1;
  let edits = positions || (at >= 0 ? [at] : isolatedEdits(a, b, escape ? checkContext : undefined));
  let escapeChanges = false;
  if (edits && escape) {
    if (options.expand) {
      plain ??= plainDistinctNeighbors?.(a) !== undefined;
      plain = plain && plainDistinctNeighbors(edits.map(i => b[i])) !== undefined;
    }
    if (plain) {
      escape = undefined;
    } else if (!safeEdits(a, b, edits)) {
      if (unambiguousControls(a, b, edits)) escapeChanges = true;
      else edits = undefined;
    }
  }
  let count;
  if (edits) {
    if (escapeChanges) parts = escapedPatches(a, b, edits, options, color);
    parts ??= renderEdits(a, b, edits, options, {escape, color, escapeChanges, plain});
    count = edits.length;
  } else {
    if (options.expand) return;
    const alignment = alignLines(a, b, escape, cache, options === standardCompact && options, color);
    if (!alignment) return;
    ({parts, count} = renderAlignment(alignment.left, b, alignment.matches, options, color));
  }
  if (cache && context <= MAX_CACHED_CONTEXT) {
    rememberHunks(cache, received, {a, b, context, color, hunks: parts, count});
  }
  return renderHunks(annotation(options, {a: count, b: count}), parts);
};

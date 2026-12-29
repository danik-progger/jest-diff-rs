'use strict';

const {contextFor, rememberHunks} = require('./cache.cjs');
const {plainLines} = require('../shapes.cjs');
const {isolatedEdits, safeEdits, alignLines} = require('./edits.cjs');
const {renderHunks, renderEdits, renderAlignment} = require('./render.cjs');

const MAX_CACHED_CONTEXT = 8;

// Bound temporary references and leave dense spans to the regular renderer.
function plainContext(a, b, edits, context) {
  const size = edits.length * (2 * context + 2);
  if (!plainLines || !context || size > 4096 || size > a.length) return false;
  const visible = [];
  for (const i of edits) {
    visible.push(b[i]);
    const end = Math.min(a.length, i + context + 1);
    for (let j = Math.max(0, i - context); j < end; j++) visible.push(a[j]);
  }
  return plainLines(visible);
}

// Render only the visible spans. Other styles use Jest's full formatter.
module.exports = function compact(
  a,
  b,
  options,
  {defaults, annotation},
  {escape, received, positions, saved},
) {
  if (
    options.expand ||
    Object.keys(defaults).some(
      k =>
        k !== 'expand' &&
        k !== 'contextLines' &&
        k !== 'includeChangeCounts' &&
        k !== 'omitAnnotationLines' &&
        options[k] !== defaults[k],
    )
  )
    return;
  const color = defaults.changeColor.level !== 0;
  if (!color && saved && saved.context === options.contextLines) {
    const count = saved.count;
    return renderHunks(annotation(options, {a: count, b: count}), saved.hunks);
  }
  const cache = color || !received ? null : contextFor(a.length);
  let edits = positions || isolatedEdits(a, b);
  if (edits && escape) {
    if (plainContext(a, b, edits, options.contextLines)) escape = undefined;
    else if (!safeEdits(a, b, edits)) edits = undefined;
  }
  let parts, count;
  if (edits) {
    parts = renderEdits(a, b, edits, options, {escape, color});
    count = edits.length;
  } else {
    const matches = alignLines(a, b, escape, cache);
    if (!matches) return;
    ({parts, count} = renderAlignment(a, b, matches, options, color));
  }
  const context = options.contextLines;
  if (cache && context <= MAX_CACHED_CONTEXT) {
    rememberHunks(cache, received, {a, b, context, hunks: parts, count});
  }
  return renderHunks(annotation(options, {a: count, b: count}), parts);
};

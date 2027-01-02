'use strict';

const {createWindow, fillEscaped, plainLines, patchFormat} = require('../shapes.cjs');
const {createPatchMark} = require('../jest/joinAlignedDiffs');

function renderHunks(header, hunks) {
  let result = header + hunks[0];
  for (let i = 1; i < hunks.length; i++) result += '\n' + hunks[i];
  return result;
}

let commonStyle;
const styles = new WeakMap();

function style(paint) {
  let pair = styles.get(paint);
  if (!pair) {
    pair = paint('\0').split('\0');
    styles.set(paint, pair);
  }
  return pair;
}

// Consecutive common lines share one separator, including Chalk's closing and opening codes.
function expandedLines(a, b, edits, {common, left, right}) {
  const separator = common[1] + '\n' + common[0];
  let text = '';
  let i = 0;
  for (let k = 0; k <= edits.length; k++) {
    const at = k === edits.length ? a.length : edits[k];
    if (i < at) {
      text += common[0] + a[i++];
      while (i < at) text += separator + a[i++];
      text += common[1];
      if (i < a.length) text += '\n';
    }
    if (i === a.length) break;
    text += left[0] + a[i] + left[1];
    text += '\n' + right[0] + b[i] + right[1];
    if (++i < a.length) text += '\n';
  }
  return [text];
}

// Only the patch coordinates and styles survive from the previous call.
let headings;
function plainPatches(a, b, edits, options, color) {
  const context = options.contextLines;
  if (!options.expand && edits.length > 128) return;
  if (!headings || headings.color !== color) {
    const line = (paint, indicator) => paint(indicator + ' \0').split('\0');
    headings = {
      color,
      patches: [],
      common: line(options.commonColor, ' '),
      left: line(options.aColor, '-'),
      right: line(options.bColor, '+'),
    };
  }
  if (options.expand) return expandedLines(a, b, edits, headings);
  const {patches, common, left, right} = headings;
  const prefix = '\n' + common[0];
  const suffix = common[1];
  const remove = '\n' + left[0];
  const add = '\n' + right[0];
  const parts = [];
  let i = 0;
  for (let k = 0; k < edits.length; k++) {
    const at = edits[k];
    const start = Math.max(0, at - context);
    const end = Math.min(a.length, at + context + 1);
    if ((k && start <= i) || (!start && end === a.length)) return;
    let patch = patches[k];
    if (!patch || patch.start !== start || patch.end !== end) {
      const range = start + 1 + ',' + (end - start);
      const title = options.patchColor('@@ -' + range + ' +' + range + ' @@');
      patch = patches[k] = {start, end, title};
    }
    let text = patch.title;
    for (i = start; i < at; i++) {
      text = color ? text + prefix + a[i] + suffix : text + prefix + a[i];
    }
    text += remove + a[i] + left[1];
    text += add + b[i] + right[1];
    for (i = at + 1; i < end; i++) {
      text = color ? text + prefix + a[i] + suffix : text + prefix + a[i];
    }
    parts.push(text);
  }
  return parts;
}

// Only the separators and positions survive. Each call supplies fresh, validated lines.
let previousEdits, windowLayout;
function renderWindow(a, b, edits, options, color) {
  const length = a.length;
  const context = options.contextLines;
  if (!createWindow || edits.length * (2 * context + 2) > length) return;
  if (edits.length < 2 || edits.length > 128 || length > 65536) return;
  const previous = previousEdits;
  previousEdits = edits;
  if (!previous || previous.length !== edits.length || previous[0] !== edits[0]) {
    windowLayout = undefined;
    return;
  }
  if (!windowLayout || windowLayout.length !== length || windowLayout.color !== color) {
    windowLayout = buildWindow(length, previous, edits, options, color);
    if (!windowLayout) return;
  }
  return fillWindow(a, b, edits, windowLayout);
}

function fillWindow(a, b, edits, {render, controls, tail, indices, insertions}) {
  // Gather expected lines in one pass, then replace just the insertion slots.
  const visible = new Array(indices.length + 1);
  visible[0] = controls;
  for (let i = 0; i < indices.length; i++) visible[i + 1] = a[indices[i]];
  for (let i = 0; i < edits.length; i++) {
    const slot = insertions[i];
    if (edits[i] !== indices[slot]) {
      windowLayout = undefined;
      return;
    }
    visible[slot + 1] = b[edits[i]];
  }
  try {
    const text = Reflect.apply(render, null, visible);
    if (text !== undefined) return [text + tail];
  } catch (error) {
    // Deep callers may lack space for all visible arguments. Fall back to the array scan.
    if (!(error instanceof RangeError)) throw error;
  }
}

function buildWindow(length, previous, edits, options, color) {
  const context = options.contextLines;
  for (let i = 1; i < edits.length; i++) {
    if (edits[i] !== previous[i] || edits[i] - edits[i - 1] <= 2 * context + 1) return;
  }
  const sample = new Array(length).fill('\0');
  const parts = plainPatches(sample, sample, edits, options, color);
  if (!parts) return;
  const separators = parts.join('\n').split('\0');
  const tail = separators.pop();
  if (separators.some(s => s.length > 127)) return;
  const controls = separators.join('').match(/[\x00-\x1f\\\x7f-\xff]/g)?.length ?? 0;
  const indices = [];
  const insertions = [];
  const format = separators.map(s => String.fromCharCode(s.length) + s);
  for (const at of edits) {
    for (let i = Math.max(0, at - context); i < at; i++) indices.push(i);
    // The high bit marks the deletion. Its insertion takes the next slot.
    const deletion = indices.length;
    const prefix = separators[deletion];
    format[deletion] = String.fromCharCode(prefix.length | 128) + prefix;
    insertions.push(deletion + 1);
    indices.push(at, at);
    const end = Math.min(length, at + context + 1);
    for (let i = at + 1; i < end; i++) indices.push(i);
  }
  const render = createWindow(format.join(''));
  return {length, color, render, controls, tail, indices, insertions};
}

let controlPatches;
// Templates retain no input lines, so even hidden matches need rechecking.
function repeatPatches(a, b, options, color) {
  const saved = controlPatches;
  if (!saved || saved.color !== color || saved.length !== a.length ||
      saved.context !== options.contextLines || !saved.context) return;
  const {edits} = saved;
  const k = edits.length;
  if (k * (2 * k + 1) >= a.length) return;
  let from = 0;
  for (let i = 0; i <= k; i++) {
    const at = i < k ? edits[i] : a.length;
    for (; from + 4 <= at; from += 4) {
      if (a[from] !== b[from] || a[from + 1] !== b[from + 1] ||
          a[from + 2] !== b[from + 2] || a[from + 3] !== b[from + 3] ||
          typeof a[from] !== 'string' || typeof a[from + 1] !== 'string' ||
          typeof a[from + 2] !== 'string' || typeof a[from + 3] !== 'string') return;
    }
    for (; from < at; from++) {
      if (a[from] !== b[from] || typeof a[from] !== 'string') return;
    }
    if (i === k) break;
    if (typeof a[at] !== 'string' || typeof b[at] !== 'string') return;
    from++;
  }
  // The native formatter rejects insertions with literal backslashes. Any
  // other raw spelling of their escaped text would have to be longer.
  for (const at of edits) {
    const line = b[at];
    const stop = Math.min(at + k + 1, a.length);
    for (let j = Math.max(0, at - k); j < stop; j++) {
      if (a[j].length >= line.length && (a[j].length > line.length || a[j] === line)) return;
    }
  }
  return fillPatches(a, b, saved, true);
}

function escapedPatches(a, b, edits, options, color) {
  const context = options.contextLines;
  if (!fillEscaped || options.expand || context > 8 || edits.length > 128 || a.length > 65536) return;
  const saved = controlPatches;
  if (!saved || saved.color !== color || saved.context !== context || saved.length !== a.length ||
      saved.edits.length !== edits.length || edits.some((at, i) => at !== saved.edits[i])) {
    for (let i = 1; i < edits.length; i++) {
      if (edits[i] - edits[i - 1] <= 2 * context + 1) return;
    }
    const sample = new Array(a.length).fill('\0');
    const templates = renderEdits(sample, sample, edits, options, {color, plain: true});
    controlPatches = {color, context, length: a.length, edits, templates: templates.map(patchFormat)};
  }
  return fillPatches(a, b, controlPatches, false);
}

function fillPatches(a, b, {templates, edits, context}, verify) {
  const parts = [];
  for (let k = 0; k < edits.length; k++) {
    const at = edits[k];
    const visible = [];
    const end = Math.min(a.length, at + context + 1);
    for (let j = Math.max(0, at - context); j < end; j++) {
      visible.push(a[j]);
      if (j === at) visible.push(b[j]);
    }
    const part = fillEscaped(templates[k], visible, verify ? Math.min(at, context) : -1);
    if (part === undefined) return;
    parts.push(part);
  }
  return parts;
}

function renderEdits(a, b, edits, options, {escape, color, escapeChanges, plain}) {
  if (plain && (options.expand || edits.length > 1)) {
    const patches = plainPatches(a, b, edits, options, color);
    if (patches) return patches;
  }
  const context = options.expand ? a.length : options.contextLines;
  // Only embedded ANSI codes and newlines need Chalk's per-line processing.
  if (color && !commonStyle) commonStyle = options.commonColor('  \0').split('\0');
  const parts = [];
  for (let k = 0; k < edits.length; ) {
    const first = k;
    const start = Math.max(0, edits[k] - context);
    let last = k;
    while (last + 1 < edits.length && edits[last + 1] - edits[last] <= 2 * context + 1) last++;
    const end = Math.min(a.length, edits[last] + context + 1);
    const patchNeeded = start || end < a.length;
    let text = '';
    if (patchNeeded) {
      const range = start + 1 + ',' + (end - start);
      const patch = '@@ -' + range + ' +' + range + ' @@';
      text = color ? options.patchColor(patch) : patch;
    }
    let i = start;
    while (k <= last) {
      const at = edits[k++];
      for (; i < at; i++) text += common(a[i]);
      const before = escapeChanges ? escape(a[at]) : a[at];
      const after = escapeChanges ? escape(b[at]) : b[at];
      const left = before ? '- ' + before : '-',
        right = after ? '+ ' + after : '+';
      text +=
        '\n' + (color ? options.aColor(left) + '\n' + options.bColor(right) : left + '\n' + right);
      i = at + 1;
      if (k > last) {
        for (; i < end; i++) text += common(a[i]);
      }
      // Expanded output is a single hunk. Avoid flattening each span with slice.
      if (options.expand && k > 1) parts[0] += text;
      else parts.push(patchNeeded && k === first + 1 ? text : text.slice(1));
      text = '';
    }
  }
  return parts;

  function common(raw) {
    if (!raw) return '\n';
    const line = escape ? escape(raw) : raw;
    if (!color) return '\n  ' + line;
    if (plain) return '\n' + commonStyle[0] + line + commonStyle[1];
    return (
      '\n' +
      (/[\n\x1b]/.test(line)
        ? options.commonColor('  ' + line)
        : commonStyle[0] + line + commonStyle[1])
    );
  }
}

// Separated gaps share a layout when their positions and visible context agree.
let layout;
// A gap that matches neither adjacent token cannot shift in either greedy embedding.
function repeatGaps(a, b, options, color) {
  if (!layout || layout.matches.length < 9 || layout.color !== color || layout.context !== options.contextLines) return;
  const {matches, deleting, length} = layout;
  const long = deleting ? a : b;
  const short = deleting ? b : a;
  if (length !== long.length || short.length !== matches.at(-3) + matches.at(deleting ? -1 : -2)) return;
  let i = 0, j = 0;
  for (let k = 0; k < matches.length; k += 3) {
    const start = matches[k + (deleting ? 1 : 2)];
    for (; j < start; j++) {
      if (long[j] === short[i - 1] || long[j] === short[i]) return;
    }
    const end = i + matches[k];
    for (; i + 4 <= end; i += 4, j += 4) {
      if (short[i] !== long[j] || short[i + 1] !== long[j + 1] ||
          short[i + 2] !== long[j + 2] || short[i + 3] !== long[j + 3] ||
          typeof short[i] !== 'string' || typeof short[i + 1] !== 'string' ||
          typeof short[i + 2] !== 'string' || typeof short[i + 3] !== 'string') return;
    }
    for (; i < end; i++, j++) {
      if (short[i] !== long[j] || typeof short[i] !== 'string') return;
    }
  }
  return fillGaps(long);
}

function separateGaps(a, b, matches, options, color) {
  const context = options.contextLines;
  const deleting = a.length > b.length;
  const lines = deleting ? a : b;
  if (
    !layout ||
    layout.context !== context ||
    layout.color !== color ||
    layout.deleting !== deleting ||
    layout.length !== lines.length ||
    layout.matches.length !== matches.length ||
    matches.some((v, i) => v !== layout.matches[i])
  ) {
    layout = gapLayout(lines.length, deleting, matches, options, color);
    if (!layout) return;
  }
  return fillGaps(lines);
}

function fillGaps(lines) {
  const {indices, parts} = layout;
  const visible = new Array(indices.length);
  let text = parts[0];
  for (let i = 0; i < indices.length; i++) {
    const line = lines[indices[i]];
    if (!line || typeof line !== 'string') return;
    visible[i] = line;
    text += line + parts[i + 1];
  }
  if (!plainLines(visible)) return;
  return {parts: [text]};
}

function gapLayout(length, deleting, matches, options, color) {
  const context = options.contextLines;
  const common = '\n' + options.commonColor('  \0');
  const change = '\n' + (deleting ? options.aColor('- \0') : options.bColor('+ \0'));
  const indices = [];
  let format = '';
  for (let i = 3; i < matches.length; i += 3) {
    const prev = i - 3;
    const before = Math.min(matches[prev], context);
    const after = Math.min(matches[i], context);
    if (i > 3 && matches[prev] <= 2 * context) return;
    const startA = matches[prev + 1] + matches[prev] - before;
    const startB = matches[prev + 2] + matches[prev] - before;
    const sizeA = matches[i + 1] + after - startA;
    const sizeB = matches[i + 2] + after - startB;
    const count = Math.max(sizeA, sizeB);
    if (count === length || indices.length + count > 2048) return;
    const start = deleting ? startA : startB;
    for (let j = start; j < start + count; j++) indices.push(j);
    if (i > 3) format += '\n';
    format += createPatchMark(startA, startA + sizeA, startB, startB + sizeB, options);
    format += common.repeat(before) + change.repeat(count - before - after) + common.repeat(after);
  }
  return {context, color, deleting, length, matches, indices, parts: format.split('\0')};
}

// A line can appear as common text, a deletion or an insertion.
function renderAlignment(a, b, matches, options, color, escape) {
  // shortcut: cache at most 128 runs with both ends matched, otherwise use the span renderer.
  if (
    escape && plainLines &&
    matches.length >= 6 && matches.length <= 384 &&
    matches[1] === 0 && matches[2] === 0 &&
    matches.at(-3) + matches.at(-2) === a.length &&
    matches.at(-3) + matches.at(-1) === b.length
  ) {
    const result = separateGaps(a, b, matches, options, color);
    if (result) return result;
  }
  const context = options.contextLines;
  const parts = [];
  let ai = 0,
    bi = 0,
    startA = 0,
    startB = 0,
    common = 0;
  // The header needs the end coordinates, so fill it after the visible spans.
  let patchIndex = 0;

  function flush() {
    const patch =
      '@@ -' +
      (startA + 1) +
      ',' +
      (ai - startA) +
      ' +' +
      (startB + 1) +
      ',' +
      (bi - startB) +
      ' @@';
    parts[patchIndex] = color ? options.patchColor(patch) : patch;
    patchIndex = parts.length;
  }

  const recent = [];
  function span(lines, start, end, indicator, paint) {
    if (start === end) return;
    if (parts.length === patchIndex) parts.push('');
    const common = indicator === ' ';
    const n = end - start;
    const previous = common && n <= 32 && recent[n];
    if (previous) {
      let i = 0;
      while (i < n && lines[start + i] === lines[previous.start + i]) i++;
      if (i === n) {
        parts.push(previous.text);
        return;
      }
    }
    const plain = escape && n >= 4 && plainLines?.(lines.slice(start, end));
    const pair = color && style(paint);
    const prefix = (pair ? pair[0] : '') + indicator + ' ';
    const suffix = pair ? pair[1] : '';
    let text = '';
    for (let i = start; i < end; i++) {
      const value = !plain && escape ? escape(lines[i]) : lines[i];
      if (i !== start) text += '\n';
      if (!value) text += common ? '' : paint(indicator);
      else if (plain || !color || !/[\n\x1b]/.test(value)) text += prefix + value + suffix;
      else text += paint(indicator + ' ' + value);
    }
    parts.push(text);
    if (common && n <= 32) recent[n] = {start, text};
  }

  function equal(n) {
    span(a, ai, ai + n, ' ', options.commonColor);
    ai += n;
    bi += n;
  }

  for (let k = 0; k <= matches.length; k += 3) {
    const endA = matches[k + 1] ?? a.length,
      endB = matches[k + 2] ?? b.length;
    span(a, ai, endA, '-', options.aColor);
    span(b, bi, endB, '+', options.bColor);
    ai = endA;
    bi = endB;
    const n = matches[k] ?? 0;
    common += n;
    const first = !ai && !bi,
      last = ai + n === a.length && bi + n === b.length;
    if (first && n > context) {
      startA = startB = ai = bi = n - context;
      equal(context);
    } else if (last && n > context) {
      equal(context);
      break;
    } else if (n > 2 * context) {
      equal(context);
      flush();
      startA = ai += n - 2 * context;
      startB = bi += n - 2 * context;
      equal(context);
    } else equal(n);
  }
  if (patchIndex || startA || ai < a.length || bi < b.length) flush();
  else parts.shift();
  return {parts, count: a.length - common};
}

function renderMove(a, move, options, color) {
  const {start, split, end, runs} = move;
  const context = options.contextLines;
  if (!move.template || move.color !== color || move.context !== context) {
    const sample = new Array(a.length).fill('\0');
    const {parts} = renderAlignment(sample, sample, runs, options, color);
    move.template = parts.join('\n').split('\0');
    move.color = color;
    move.context = context;
  }
  const separators = move.template;
  let i = 0;
  let text = separators[i++];
  for (let j = Math.max(0, start - context); j < split + context; j++)
    text += a[j] + separators[i++];
  for (let j = end - context; j < end; j++) text += a[j] + separators[i++];
  for (let j = start; j < split; j++) text += a[j] + separators[i++];
  for (let j = end; j < Math.min(a.length, end + context); j++) text += a[j] + separators[i++];
  return text;
}

module.exports = {renderWindow, renderMove, repeatGaps, repeatPatches, escapedPatches, renderHunks, renderEdits, renderAlignment};

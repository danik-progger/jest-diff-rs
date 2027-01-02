'use strict';

const chalk = require('chalk');
const {repeatPeriod} = require('./periodic.cjs');
const {standard} = require('./compare.cjs');
const compactOptions = require('./options.cjs');
const compact = require('./compact.cjs');
const {singleEdit, repeatMove} = require('./edits.cjs');
const {renderMove, renderEdits, repeatPatches, renderHunks} = require('./render.cjs');
const {packedPair, sameShape, createSingle, patchFormat} = require('../shapes.cjs');
const {snapshot, skipSnapshot} = require('./cache.cjs');
const formatRecords = require('../records.cjs');

// flatMap may leave a dense array with the same shape as an array with holes.
const holey = [0, , ''];
function borrowable(a, b) {
  if (!sameShape?.(holey, b) || !packedPair(a, a)) return false;
  // Own indices precede named keys. Holes must never invoke inherited getters.
  return Array.prototype.length === 0 &&
    Object.getPrototypeOf(Array.prototype) === Object.prototype &&
    !/^\d/.test(Object.getOwnPropertyNames(Object.prototype)[0]);
}

const MIN_COMPACT_LINES = 16;

module.exports = function lineDiff({
  normalize,
  escape,
  isEmptyString,
  printAnnotation,
  printDiffLines,
  compareLines,
}) {
  const defaults = normalize();
  const standardCompact = {...defaults, expand: false};
  let header;
  function annotation(options, counts) {
    if (options !== standardCompact) return printAnnotation(options, counts);
    const level = defaults.changeColor.level;
    if (!header || header.level !== level) header = {level, text: printAnnotation(options)};
    return header.text;
  }
  const renderer = {defaults, standardCompact, annotation};

  function diffRecords(a, b, options) {
    const records = formatRecords(a, b, options, defaults.contextLines);
    if (!records) return;
    const {left, right, positions} = records;
    if (!positions && left.every((line, i) => line === right[i])) return null;
    const normalized = normalize(options);
    const result = compact(left, right, normalized, renderer, {positions});
    // Partial records omit hidden rows. Let Jest serialize the originals on fallback.
    if (result !== undefined || positions) return result;
    return printDiffLines(compareLines(left, right, true), normalized);
  }

  // Small files have at most 63 edit positions. Layouts retain no input lines.
  const layouts = Object.create(null);
  let single;
  function singleLayout(a, b, color) {
    const length = a.length;
    const at = singleEdit(a, b);
    if (at < 0) return;
    const saved = layouts[at];
    if (saved && saved.length === length && saved.color === color) return saved;
    const sample = new Array(length).fill('\0');
    const [body] = renderEdits(sample, sample, [at], standardCompact, {color, plain: true});
    const layout = String.fromCharCode(at, standardCompact.contextLines);
    const render = createSingle(layout + patchFormat(annotation(standardCompact) + body));
    const entry = {length, at, color, render};
    layouts[at] = entry;
    return entry;
  }

  function diffLinesUnified(a, b, options) {
    const packed = packedPair(a, b);
    if (packed && createSingle && a.length < 64 && a.length >= MIN_COMPACT_LINES &&
        a.length === b.length && compactOptions(options)) {
      const color = chalk.level !== 0;
      if (!single || single.length !== a.length || single.color !== color || a[single.at] === b[single.at])
        single = singleLayout(a, b, color);
      if (single) {
        // Pass packed left lines as arguments. The native scan checks every right line.
        const text = Reflect.apply(single.render, b, a);
        if (text !== undefined) return text;
      }
    }
    return diffLines(a, b, options, packed);
  }

  function diffLines(a, b, options, packed) {
    if ((packed || (standard(a) && standard(b))) && a.length >= MIN_COMPACT_LINES && b.length > 1) {
      const reusable = a.length >= 64 && a.length === b.length;
      // Borrow packed arrays only when options cannot mutate them and no cache retains them.
      const standardOptions = (packed || (a.length < b.length && borrowable(a, b))) && compactOptions(options);
      if (reusable && standardOptions) {
        const repeated = repeatPeriod(a, b, defaults.changeColor.level !== 0);
        if (repeated) return annotation(standardCompact) + repeated;
        const moved = repeatMove(a, b, standardCompact.contextLines);
        if (moved) return annotation(standardCompact) +
          renderMove(a, moved, standardCompact, defaults.changeColor.level !== 0);
      }
      const saved = reusable && packed && snapshot(a, b);
      const direct = standardOptions &&
        (!reusable || (!saved && skipSnapshot(a, b)));
      if (!saved && reusable && standardOptions) {
        const hunks = repeatPatches(a, b, standardCompact, defaults.changeColor.level !== 0);
        if (hunks) return renderHunks(annotation(standardCompact), hunks);
      }
      const left = saved ? saved.a : direct ? a : a.slice();
      // An indexed getter on the left can replace the right array's methods.
      if (!direct && !packed && !standard(b)) {
        const x = left.map(escape);
        const y = isEmptyString(b) ? [] : b.map(escape);
        return printDiffLines(compareLines(x, y, false), normalize(options));
      }
      const right = saved ? saved.b : direct ? b : isEmptyString(b) ? [] : b.slice();
      const normalized = standardOptions || (!packed && compactOptions(options)) ? standardCompact : normalize(options);
      if (left.length > 1 && right.length > 1) {
        const result = compact(left, right, normalized, renderer, {
          escape,
          received: b,
          direct,
          saved:
            !reusable || packed || left.length !== right.length ? saved : snapshot(left, right, b),
        });
        if (result !== undefined) return result;
      }
      const x = left.map(escape);
      const y = right.map((v, i) => (typeof v === 'string' && v === x[i] ? v : escape(v)));
      return printDiffLines(compareLines(x, y, true), normalized);
    }
    const left = isEmptyString(a) ? [] : a.map(escape);
    const right = isEmptyString(b) ? [] : b.map(escape);
    return printDiffLines(compareLines(left, right, false), normalize(options));
  }

  return {diffLinesUnified, diffRecords};
};

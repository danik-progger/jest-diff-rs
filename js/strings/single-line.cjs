'use strict';

const chalk = require('chalk');
const {createHighlight, patchFormat, plainPair} = require('../shapes.cjs');
const MAX_CACHED_UNITS = 256;

module.exports = function singleLine(defaults, fallback) {
  const plainHeader =
    defaults.aIndicator +
    ' ' +
    defaults.aAnnotation +
    '\n' +
    defaults.bIndicator +
    ' ' +
    defaults.bAnnotation +
    '\n\n' +
    defaults.aIndicator +
    ' ';
  const plainSeparator = '\n' + defaults.bIndicator + ' ';
  let expected, received, plain;
  let repeated = false;
  let colors, edit;
  let highlightInsert, highlightDelete;

  function coloredParts() {
    const {aIndicator, bIndicator, aColor, bColor} = defaults;
    const header =
      aColor(aIndicator + ' ' + defaults.aAnnotation) +
      '\n' +
      bColor(bIndicator + ' ' + defaults.bAnnotation) +
      '\n\n';
    const template = aColor(aIndicator + ' \0') + '\n' + bColor(bIndicator + ' \0');
    const [left, separator, right] = template.split('\0');
    return {header, start: header + left, separator, right};
  }

  const diffStringsUnified = (a, b, options) => {
    if (options !== undefined || a === b) return fallback(a, b, options);
    if (chalk.level !== 0) {
      if (typeof a !== 'string' || typeof b !== 'string') return fallback(a, b, options);
      if (createHighlight && !highlightInsert) prepareFormats();
      const added = a.length < b.length;
      const result = added ? highlightInsert?.(a, b) : highlightDelete?.(b, a);
      if (result !== undefined) return result;
      if (!a || !b || a.length === b.length || a.length > MAX_CACHED_UNITS || b.length > MAX_CACHED_UNITS)
        return fallback(a, b, options);
      const text = added ? insertion(a, b, true) : insertion(b, a, false);
      return text ?? fallback(a, b, options);
    }
    // Compare by value in JS only after the native check sees the same pair twice.
    if (repeated && a === expected && b === received) return plain;
    if (plainPair) {
      const result = plainPair(a, b, expected, received, plain);
      repeated = typeof result === 'string';
      if (repeated) return result;
      if (result) {
        expected = a;
        received = b;
        plain = plainHeader + a + plainSeparator + b;
        return plain;
      }
    }
    return formatPlain(a, b, options);
  };

  function formatPlain(a, b, options) {
    if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return fallback(a, b, options);
    // A common prefix keeps the character diff on Jest's unescaped path.
    if (a.charCodeAt(0) === b.charCodeAt(0)) {
      if (b.includes('\n')) return fallback(a, b, options);
      if (a.includes('\n')) return fallback(a, b, options);
      if (a.length <= MAX_CACHED_UNITS && b.length <= MAX_CACHED_UNITS) {
        expected = a;
        received = b;
        repeated = true;
        plain = plainHeader + a + plainSeparator + b;
        return plain;
      }
    } else if (/[\x00-\x1f\x7f-\x9f]/.test(a) || /[\x00-\x1f\x7f-\x9f]/.test(b))
      return fallback(a, b, options);
    return plainHeader + a + plainSeparator + b;
  }

  function prepareFormats() {
    const marked = '\0' + defaults.changeColor('\0') + '\0';
    highlightInsert = createHighlight(patchFormat(pair('\0', marked)), true);
    highlightDelete = createHighlight(patchFormat(pair(marked, '\0')), false);
  }

  function insertion(short, long, added) {
    if (long.includes('\n') || long.includes('\x1b')) return;
    if (
      edit &&
      long.length - short.length === edit.size &&
      short.endsWith(edit.tail) &&
      long.endsWith(edit.suffix)
    ) {
      const at = short.length - edit.tail.length;
      const head = short.slice(0, at);
      if (!long.startsWith(head) || (at && edit.tail && short[at - 1] === edit.last)) return;
      return added
        ? colors.start + short + colors.separator + head + edit.end
        : colors.start + head + edit.marked + colors.separator + short + colors.right;
    }
    let i = 0;
    while (i < short.length && short.charCodeAt(i) === long.charCodeAt(i)) i++;
    const end = i + long.length - short.length;
    // Semantic cleanup can slide an interior edit left over a repeated character.
    if (i && i < short.length && short[i - 1] === long[end - 1]) return;
    const tail = short.slice(i);
    if (tail !== long.slice(end)) return;
    const marked = defaults.changeColor(long.slice(i, end)) + tail;
    colors ??= coloredParts();
    edit = {tail, size: end - i, suffix: long.slice(i), last: long[end - 1], marked, end: marked + colors.right};
    const text = short.slice(0, i) + marked;
    return added ? pair(short, text) : pair(text, short);
  }

  function highlight(diffs) {
    const {changeColor} = defaults;
    let left = '',
      right = '';
    for (const part of diffs) {
      if (part[0] === 0) {
        left += part[1];
        right += part[1];
      } else if (part[0] === -1) left += changeColor(part[1]);
      else right += changeColor(part[1]);
    }
    return pair(left, right);
  }

  function pair(left, right) {
    const {aIndicator, bIndicator, aColor, bColor} = defaults;
    if (!chalk.level) return plainHeader + left + plainSeparator + right;
    const {header} = colors ??= coloredParts();
    return header + aColor(aIndicator + ' ' + left) + '\n' + bColor(bIndicator + ' ' + right);
  }
  return {diffStringsUnified, highlight};
};

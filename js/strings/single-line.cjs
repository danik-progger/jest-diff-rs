'use strict';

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
  let expected, received, prefix;

  const diffStringsUnified = (a, b, options) => {
    if (
      options !== undefined ||
      defaults.changeColor.level !== 0 ||
      typeof a !== 'string' ||
      typeof b !== 'string' ||
      !a ||
      !b ||
      a === b
    )
      return fallback(a, b, options);
    if (a === expected && b === received) return prefix + b;
    // A common prefix keeps the character diff on Jest's unescaped path.
    if (a.charCodeAt(0) === b.charCodeAt(0)) {
      if (b.includes('\n')) return fallback(a, b, options);
      if (a === expected) return prefix + b;
      if (a.includes('\n')) return fallback(a, b, options);
      if (a.length <= MAX_CACHED_UNITS) {
        expected = a;
        received = b.length <= MAX_CACHED_UNITS ? b : undefined;
        prefix = plainHeader + a + plainSeparator;
        return prefix + b;
      }
    } else if (/[\x00-\x1f\x7f-\x9f]/.test(a) || /[\x00-\x1f\x7f-\x9f]/.test(b))
      return fallback(a, b, options);
    return plainHeader + a + plainSeparator + b;
  };

  function highlight(diffs) {
    const {aIndicator, bIndicator, aColor, bColor, changeColor} = defaults;
    let left = aIndicator + ' ',
      right = bIndicator + ' ';
    for (const part of diffs) {
      if (part[0] === 0) {
        left += part[1];
        right += part[1];
      } else if (part[0] === -1) left += changeColor(part[1]);
      else right += changeColor(part[1]);
    }
    return (
      aColor(aIndicator + ' ' + defaults.aAnnotation) +
      '\n' +
      bColor(bIndicator + ' ' + defaults.bAnnotation) +
      '\n\n' +
      aColor(left) +
      '\n' +
      bColor(right)
    );
  }
  return {diffStringsUnified, highlight};
};

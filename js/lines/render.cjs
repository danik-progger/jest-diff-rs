'use strict';

function renderHunks(header, hunks) {
  let result = header + hunks[0];
  for (let i = 1; i < hunks.length; i++) result += '\n' + hunks[i];
  return result;
}

function renderEdits(a, b, edits, options, {escape, color}) {
  const context = options.contextLines;
  // Only embedded ANSI codes and newlines need Chalk's per-line processing.
  const [open, close] = color ? options.commonColor('  \0').split('\0') : ['  ', ''];
  const parts = [];
  for (let k = 0; k < edits.length;) {
    const first = k;
    const start = Math.max(0, edits[k] - context);
    let last = k;
    while (last + 1 < edits.length && edits[last + 1] - edits[last] <= 2 * context + 1) last++;
    const end = Math.min(a.length, edits[last] + context + 1);
    const patchNeeded = start || end < a.length;
    let text = '';
    if (patchNeeded) {
      const range = (start + 1) + ',' + (end - start);
      const patch = '@@ -' + range + ' +' + range + ' @@';
      text = color ? options.patchColor(patch) : patch;
    }
    let i = start;
    while (k <= last) {
      const at = edits[k++];
      for (; i < at; i++) text += common(a[i]);
      const left = a[at] ? '- ' + a[at] : '-', right = b[at] ? '+ ' + b[at] : '+';
      text += '\n' + (color ? options.aColor(left) + '\n' + options.bColor(right) : left + '\n' + right);
      i = at + 1;
      if (k > last) {
        for (; i < end; i++) text += common(a[i]);
      }
      parts.push(patchNeeded && k === first + 1 ? text : text.slice(1));
      text = '';
    }
  }
  return parts;

  function common(raw) {
    if (!raw) return '\n';
    const line = escape ? escape(raw) : raw;
    if (!color) return '\n  ' + line;
    return '\n' + (/[\n\x1b]/.test(line) ? options.commonColor('  ' + line) : open + line + close);
  }
}

// Only format visible runs. The same line can appear in any of the three roles.
function renderAlignment(a, b, matches, options, color) {
  const context = options.contextLines;
  const parts = [];
  let ai = 0, bi = 0, startA = 0, startB = 0, common = 0;
  // The header needs the end coordinates, so fill it after the visible spans.
  let patchIndex = 0;

  function flush() {
    const patch = '@@ -' + (startA + 1) + ',' + (ai - startA) +
      ' +' + (startB + 1) + ',' + (bi - startB) + ' @@';
    parts[patchIndex] = color ? options.patchColor(patch) : patch;
    patchIndex = parts.length;
  }

  function span(lines, start, end, indicator, paint) {
    if (start === end) return;
    if (parts.length === patchIndex) parts.push('');
    let text = '';
    for (let i = start; i < end; i++) {
      const line = lines[i] ? indicator + ' ' + lines[i] : indicator.trim();
      if (i !== start) text += '\n';
      text += color && line ? paint(line) : line;
    }
    parts.push(text);
  }

  function equal(n) {
    span(a, ai, ai + n, ' ', options.commonColor);
    ai += n;
    bi += n;
  }

  for (let k = 0; k <= matches.length; k += 3) {
    const endA = matches[k + 1] ?? a.length, endB = matches[k + 2] ?? b.length;
    span(a, ai, endA, '-', options.aColor);
    span(b, bi, endB, '+', options.bColor);
    ai = endA;
    bi = endB;
    const n = matches[k] ?? 0;
    common += n;
    const first = !ai && !bi, last = ai + n === a.length && bi + n === b.length;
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

module.exports = {renderHunks, renderEdits, renderAlignment};

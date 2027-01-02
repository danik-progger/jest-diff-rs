'use strict';

const {renderAlignment} = require('./render.cjs');
const {plainPeriod} = require('../shapes.cjs');

let layout;

// Render the actual Myers alignment with placeholders, then intern repeated fragments.
function rememberPeriod(x, y, period, matches, options, color) {
  // shortcut: keep one small alphabet and at most 32 distinct fragments.
  if (!plainPeriod || period < 2 || period > 16 || x.length > 4096) return;
  const source = new Uint16Array(x.length);
  for (let i = 0; i < x.length; i++) {
    if (x[i] !== i % period) return;
    source[i] = y[i] === x[i] ? i : y[i] === x[i + 1] ? i + 1 : y[i];
  }
  const marker = id => String.fromCharCode(0xe000 + id);
  const {parts} = renderAlignment(Array.from(x, marker), Array.from(y, marker), matches, options, color);
  const boundary = marker(period - 1);
  const chunks = parts.join('\n').split(boundary);
  const order = [];
  const templates = [];
  const ids = new Map();
  for (let i = 0; i < chunks.length; i++) {
    const chunk = i ? boundary + chunks[i] : chunks[i];
    if (!ids.has(chunk)) {
      if (templates.length === 32) return;
      ids.set(chunk, templates.length);
      templates.push(chunk.split(/([\ue000-\ue00f])/).map((v, j) => j % 2 ? v.charCodeAt(0) - 0xe000 : v));
    }
    order.push(ids.get(chunk));
  }
  layout = {source, period, templates, order, color};
}

function repeatPeriod(a, b, color) {
  if (!layout || layout.source.length !== a.length || layout.color !== color || typeof a[0] !== 'string') return;
  const {source, period, templates, order} = layout;
  const width = a[0].length;
  for (let i = 0; i < a.length; i++) {
    if (a[source[i]] !== b[i]) return;
  }
  if (!plainPeriod(a, width, period)) return;
  const fragments = [];
  for (let i = 0; i < templates.length; i++) {
    const template = templates[i];
    let part = template[0];
    for (let j = 1; j < template.length; j += 2) part += a[template[j]] + template[j + 1];
    fragments.push(part);
  }
  let result = '';
  for (let i = 0; i < order.length; i++) result += fragments[order[i]];
  return result;
}

module.exports = {rememberPeriod, repeatPeriod};

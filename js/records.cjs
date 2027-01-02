'use strict';
const {isProxy} = require('node:util').types;
const {isolatedEdits} = require('./lines/edits.cjs');
const compactOptions = require('./lines/options.cjs');
const uniformRows = require('./shapes.cjs');
const {sameShape, packedPair} = uniformRows;
const MIN_SPARSE_ROWS = 64;
const MAX_EDIT_FRACTION = 1 / 8;
const getter = Object.prototype.__lookupGetter__;
const special =
  /^(?:constructor|nodeType|toJSON|\$\$typeof|@@__IMMUTABLE_|asymmetricMatch)|["\\\n]/;
function plainArray(rows) {
  return (
    !isProxy(rows) &&
    Array.isArray(rows) &&
    Object.getPrototypeOf(rows) === Array.prototype &&
    rows.length &&
    !(
      'toJSON' in rows ||
      Symbol.toStringTag in rows ||
      'nodeType' in rows ||
      '$$typeof' in rows ||
      '@@__IMMUTABLE_ITERABLE__@@' in rows ||
      '@@__IMMUTABLE_RECORD__@@' in rows ||
      Object.hasOwn(rows, 'constructor')
    )
  );
}
function keysOf(row) {
  if (
    row &&
    typeof row === 'object' &&
    !isProxy(row) &&
    Object.getPrototypeOf(row) === Object.prototype &&
    !('toJSON' in row) &&
    !Object.getOwnPropertySymbols(row).length &&
    Object.prototype.toString.call(row) === '[object Object]'
  )
    return Object.getOwnPropertyNames(row);
}
function sameKeys(keys, shape) {
  if (!keys || !shape || keys.length !== shape.length) return false;
  for (let i = 0; i < keys.length; i++) if (keys[i] !== shape[i]) return false;
  return true;
}
function text(value) {
  if (typeof value === 'string') return '"' + value + '"';
  return Object.is(value, -0) ? '-0' : String(value);
}

function fieldsFor(keys) {
  return keys
    .slice()
    .sort()
    .map(key => ({key, label: '    "' + key + '": '}));
}

// Flat records have one indentation per line kind, so adding indentation
// preserves line equality. Reject hooks or fields that need pretty-format.
function records(a, b, options, contextLines) {
  if (!plainArray(a) || !plainArray(b) || a.length !== b.length) return;
  // Only a plain window mock can pass row validation and bypass pretty-format's window guard.
  if ('window' in globalThis && keysOf(globalThis.window)) return;
  if (
    a.length >= MIN_SPARSE_ROWS &&
    Number.isSafeInteger(contextLines) &&
    contextLines >= 0 &&
    compactOptions(options)
  ) {
    const edits = sparseEdits(a, b);
    if (edits) return formatVisibleRows(a, b, edits, contextLines);
    return formatAllRows(a, b, contextLines);
  }
  return formatAllRows(a, b);
}

function formatAllRows(a, b, contextLines) {
  const left = ['Array ['],
    right = ['Array ['];
  let shape, fields;
  for (let i = 0; i < a.length; i++) {
    if (!Object.hasOwn(a, i) || !Object.hasOwn(b, i) || getter.call(a, i) || getter.call(b, i))
      return;
    const x = a[i],
      y = b[i];
    const keys = keysOf(x);
    if (!keys || !keys.length) return;
    if (!sameKeys(keys, shape)) {
      if (keys.some(k => special.test(k))) return;
      shape = keys;
      fields = fieldsFor(keys);
    }
    if (x !== y && !sameKeys(keysOf(y), shape)) return;
    left.push('  Object {');
    right.push('  Object {');
    for (let j = 0; j < fields.length; j++) {
      const {key, label} = fields[j];
      const before = dataValue(x, key);
      if (!isPrintable(before)) {
        if (contextLines !== undefined && typeof before === 'object')
          return nestedRows(a, b, contextLines);
        return;
      }
      const line = label + text(before) + ',';
      left.push(line);
      const after = x === y ? before : dataValue(y, key);
      if (!Object.is(before, after) && !isPrintable(after)) return;
      right.push(Object.is(before, after) ? line : label + text(after) + ',');
    }
    left.push('  },');
    right.push('  },');
  }
  left.push(']');
  right.push(']');
  return {left, right};
}

const invalid = Symbol('accessor or hidden field');
function dataValue(row, key) {
  const d = Object.getOwnPropertyDescriptor(row, key);
  return d?.enumerable && Object.hasOwn(d, 'value') ? d.value : invalid;
}

function isPrintable(v) {
  return (
    v === null ||
    typeof v === 'number' ||
    typeof v === 'boolean' ||
    v === undefined ||
    (typeof v === 'string' && !/["\\\n]/.test(v))
  );
}
// A uniform field replaced in isolated rows cannot match any other line.
// Check the whole shape before restricting formatting to visible context.
function sparseEdits(a, b) {
  const shape = keysOf(Object.getOwnPropertyDescriptor(a, 0)?.value);
  if (!shape?.length || shape.some(key => special.test(key))) return;
  const uniform = uniformRows(a, b, shape);
  const changes = [];
  let field, original;
  for (let i = 0; i < a.length; i++) {
    if (!uniform && (getter.call(a, i) || getter.call(b, i))) return;
    const x = a[i],
      y = b[i];
    // Indexed keys can vary even when V8 reports identical named properties.
    if (uniform) {
      if (
        Object.keys(x).length !== shape.length ||
        (x !== y && Object.keys(y).length !== shape.length)
      )
        return;
    } else if (
      keysOf(x)?.length !== shape.length ||
      (x !== y && keysOf(y)?.length !== shape.length)
    )
      return;
    for (const key of shape) {
      const left = uniform ? x[key] : dataValue(x, key);
      if (!isPrintable(left)) return;
      if (x === y) continue;
      const right = uniform ? y[key] : dataValue(y, key);
      if (Object.is(left, right)) continue;
      if (!isPrintable(right)) return;
      if (!changes.length) {
        field = key;
        original = left;
      } else if (field !== key || !Object.is(left, original)) return;
      changes.push(i);
    }
  }
  if (!changes.length || changes.length > a.length * MAX_EDIT_FRACTION) return;
  for (let i = 0; i < a.length; i++) {
    if (!Object.is(a[i][field], original)) return;
  }
  return {field, changes, fields: fieldsFor(shape)};
}

function formatVisibleRows(a, b, {field, changes, fields}, contextLines) {
  const stride = fields.length + 2;
  const context = Math.ceil(contextLines / stride);
  const left = Array(a.length * stride + 2),
    right = Array(left.length);
  left[0] = right[0] = 'Array [';
  left[left.length - 1] = right[right.length - 1] = ']';
  const offset = 2 + fields.findIndex(entry => entry.key === field);
  let end = 0;
  for (const changed of changes) {
    for (let i = Math.max(end, changed - context); i <= changed + context && i < a.length; i++) {
      let k = i * stride + 1;
      left[k] = right[k] = '  Object {';
      for (const {key, label} of fields) {
        k++;
        left[k] = label + text(a[i][key]) + ',';
        right[k] = key === field ? label + text(b[i][key]) + ',' : left[k];
      }
      k++;
      left[k] = right[k] = '  },';
      end = i + 1;
    }
  }
  return {left, right, positions: changes.map(i => i * stride + offset)};
}

// Jest compares unindented lines. Indent visible spans only after proving the alignment.
function nestedRows(a, b, contextLines) {
  const left = ['Array ['];
  const right = ['Array ['];
  const padding = [''];

  let length = 1;
  const edits = [];
  function append(indent, line, other = line) {
    if (line !== other) edits.push(length);
    padding[length] = indent;
    left[length] = line;
    right[length++] = other;
  }

  // V8 shapes cover named fields only. Check the key count for extra indexed properties.
  const layouts = [];
  function layout(x, depth) {
    const cached = layouts[depth];
    if (cached && sameShape?.(cached.sample, x) && Object.keys(x).length === cached.fields.length)
      return cached;
    const keys = keysOf(x);
    if (!keys?.length || keys.some(key => special.test(key))) return;
    const sample =
      sameShape && keys.length <= 10 && !keys.some(key => /^\d/.test(key))
        ? JSON.parse('{' + keys.map(key => JSON.stringify(key) + ':null').join(',') + '}')
        : null;
    const fields = keys.sort().map(key => ({key, label: '"' + key + '": '}));
    const direct = sample && sameShape(sample, x);
    const shape = {fields, sample, direct};
    if (direct) layouts[depth] = shape;
    return shape;
  }

  // Count shared subtrees outside the context without constructing their lines.
  function countLines(x, depth) {
    if (depth > 12 || !x || typeof x !== 'object' || isProxy(x)) return NaN;
    let n = 2;
    if (Array.isArray(x)) {
      if (!packedPair(x, x) || !x.length) return NaN;
      for (let i = 0; i < x.length; i++) n += isPrintable(x[i]) ? 1 : countLines(x[i], depth + 2);
    } else {
      const shape = layout(x, depth);
      if (!shape?.direct) return NaN;
      for (const {key} of shape.fields) {
        const v = x[key];
        n += isPrintable(v) ? 1 : countLines(v, depth + 2);
      }
    }
    return n;
  }

  function visit(x, y, indent, label) {
    if (isPrintable(x)) {
      if (!Object.is(x, y) && !isPrintable(y)) return false;
      const line = label + text(x) + ',';
      append(indent, line, Object.is(x, y) ? line : label + text(y) + ',');
      return true;
    }
    // shortcut: let pretty-format handle cycles and structures deeper than six levels.
    if (indent.length > 12 || !x || typeof x !== 'object' || isProxy(x)) return false;
    const child = indent + '  ';
    if (Array.isArray(x)) {
      const direct = packedPair(x, y);
      if (!direct && (!plainArray(x) || (x !== y && !plainArray(y)))) return false;
      if (!x.length || x.length !== y.length) return false;
      append(indent, label + 'Array [');
      for (let i = 0; i < x.length; i++) {
        const value = direct ? x[i] : dataValue(x, i);
        const other = x === y ? value : direct ? y[i] : dataValue(y, i);
        if (!visit(value, other, child, '')) return false;
      }
      append(indent, '],');
    } else {
      const shape = layout(x, indent.length);
      if (!shape || (x !== y && !sameKeys(keysOf(y), keysOf(x)))) return false;
      append(indent, label + 'Object {');
      for (const field of shape.fields) {
        const value = shape.direct ? x[field.key] : dataValue(x, field.key);
        const other = x === y ? value : dataValue(y, field.key);
        if (!visit(value, other, child, field.label)) return false;
      }
      append(indent, '},');
    }
    return true;
  }

  const packed = packedPair(a, b);
  // Keep primitive rows visible too. They occupy less space than a record.
  const anchors = [];
  if (packed) {
    for (let i = 0; i < a.length && anchors.length <= contextLines; i++) {
      if (a[i] !== b[i] || !a[i] || typeof a[i] !== 'object') anchors.push(i);
    }
  }
  // A nonempty object or array occupies at least three lines.
  const radius = Math.ceil(contextLines / 3);
  const sparse = anchors.length > 0 && anchors.length <= contextLines;
  let next = 0;
  for (let i = 0; i < a.length; i++) {
    if (sparse) {
      if (anchors[next] < i) next++;
      const before = anchors[next - 1] ?? -Infinity;
      const after = anchors[next] ?? Infinity;
      if (i - before > radius && after - i > radius) {
        const n = countLines(a[i], 2);
        if (n) {
          length += n;
          continue;
        }
      }
    }
    if (!visit(packed ? a[i] : dataValue(a, i), packed ? b[i] : dataValue(b, i), '  ', '')) return;
  }
  append('', ']');
  const positions = sparse ? localEdits() : isolatedEdits(left, right);
  if (!positions) return;

  // With k substitutions, a competing alignment can shift at most k lines.
  function localEdits() {
    if (!edits.length || edits.length > contextLines) return;
    let last = -2;
    for (const i of edits) {
      if (i === last + 1 || left[i] === left[i - 1] || left[i] === left[i + 1]) return;
      const end = Math.min(left.length, i + edits.length + 1);
      for (let j = Math.max(0, i - edits.length); j < end; j++)
        if (left[j] === right[i]) return;
      last = i;
    }
    return edits;
  }

  let end = 0;
  for (const at of positions) {
    const start = Math.max(end, at - contextLines);
    end = Math.min(at + contextLines + 1, left.length);
    for (let i = start; i < end; i++) {
      left[i] = padding[i] + left[i];
      right[i] = padding[i] + right[i];
    }
  }
  return {left, right, positions};
}

module.exports = records;

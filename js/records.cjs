'use strict';
const {isProxy} = require('node:util').types;
const uniformRows = require('./shapes.cjs');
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
  }
  return formatAllRows(a, b);
}

function formatAllRows(a, b) {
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
      if (!isPrintable(before)) return;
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
function compactOptions(options) {
  if (
    !options ||
    isProxy(options) ||
    Object.getPrototypeOf(options) !== Object.prototype ||
    Reflect.ownKeys(options).length !== 1 ||
    'value' in Object.prototype ||
    'contextLines' in Object.prototype
  )
    return false;
  const expand = Object.getOwnPropertyDescriptor(options, 'expand');
  return expand?.enumerable && expand.value === false;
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
module.exports = records;

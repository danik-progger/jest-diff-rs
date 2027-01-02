'use strict';

const {isMap, isSet} = require('node:util').types;
const {setWindow: nativeWindow} = require('./shapes.cjs');
const compactOptions = require('./lines/options.cjs');
const {normalizeDiffOptions} = require('./jest/normalizeDiffOptions');

function standard(value, type) {
  return (
    (type === Map ? isMap(value) : isSet(value)) &&
    Object.getPrototypeOf(value) === type.prototype &&
    !Reflect.ownKeys(value).length &&
    !('toJSON' in value) &&
    value.size > 0
  );
}

// Keep one bounded numeric ordering. Values and membership are checked on every call.
let previousKeys, sortedKeys;
function mapOrder(keys) {
  if (keys.length > 1024) return keys.sort();
  if (previousKeys?.length === keys.length && keys.every((key, i) => key === previousKeys[i]))
    return sortedKeys;
  previousKeys = keys;
  sortedKeys = keys.slice().sort();
  return sortedKeys;
}

// Retain only the closest context keys on each side of the changed entry.
function setWindow(keys, changed, context) {
  const indices = nativeWindow?.(keys, changed, context);
  if (indices) {
    const at = indices[0];
    const left = Math.min(context, at);
    const visible = new Array(indices.length);
    visible[left] = changed;
    for (let i = 1; i <= left; i++) visible[left - i] = keys[indices[i]];
    for (let i = left + 1; i < indices.length; i++) visible[i] = keys[indices[i]];
    return {at, visible};
  }
  const before = [];
  const after = [];
  let at = 0;
  for (const key of keys) {
    if (typeof key !== 'string' || !primitive(key)) return;
    if (key === changed) continue;
    const lower = key < changed;
    if (lower) at++;
    const side = lower ? before : after;
    if (side.length === context && (lower ? key < side[0] : key > side[0])) continue;
    if (side.length === context) side.shift();
    let i = side.length;
    while (i && (lower ? key < side[i - 1] : key > side[i - 1])) {
      side[i] = side[i - 1];
      i--;
    }
    side[i] = key;
  }
  const visible = [...before, changed, ...after.reverse()];
  return {at, visible};
}

function changedKey(keys, other) {
  let i = 0;
  while (i + 4 <= other.length && keys[i] === other[i] && keys[i + 1] === other[i + 1] &&
      keys[i + 2] === other[i + 2] && keys[i + 3] === other[i + 3]) i += 4;
  while (i < other.length && keys[i] === other[i]) i++;
  const changed = keys[i];
  for (; i < other.length; i++) if (keys[i + 1] !== other[i]) return;
  return changed;
}

let setStyle;

// A single changed entry fixes the alignment, so sort the common keys only once.
function compactCollection(a, b, options, type) {
  if (!compactOptions(options) || !standard(a, type) || !standard(b, type)) return;
  let changed, keys;
  if (type === Map) {
    if (a.size !== b.size || Map.prototype[Symbol.iterator] !== Map.prototype.entries) return;
    keys = [...a.keys()];
    const other = [...b.keys()];
    const left = [...a.values()];
    const right = [...b.values()];
    for (let i = 0; i < keys.length; i++) {
      if (
        typeof keys[i] !== 'number' ||
        keys[i] !== other[i] ||
        typeof left[i] !== 'number' ||
        typeof right[i] !== 'number'
      )
        return;
      if (!Object.is(left[i], right[i])) {
        if (changed !== undefined) return;
        changed = keys[i];
      }
    }
    if (changed === undefined) return;
  } else {
    if (Math.abs(a.size - b.size) !== 1 || Set.prototype[Symbol.iterator] !== Set.prototype.values)
      return;
    const deleting = a.size > b.size;
    keys = [...(deleting ? a : b)];
    const other = [...(deleting ? b : a)];
    changed = changedKey(keys, other);
    if (typeof changed !== 'string') return;
  }

  // A numeric key's next digit, decimal point or exponent sorts after the entry comma.
  const {contextLines: context, commonColor, aColor, bColor} = normalizeDiffOptions();
  const map = type === Map;
  let at, visible;
  if (map) {
    keys = mapOrder(keys);
    at = keys.indexOf(changed);
  } else {
    const window = setWindow(keys, changed, context);
    if (!window) return;
    ({at, visible} = window);
  }
  // Hidden equal lines count toward patch coordinates but never reach the formatter.
  const start = Math.max(0, at + 1 - context);
  const tail = Math.max(0, keys.length - at - context);
  let body = start ? '' : '\n' + commonColor(map ? '  Map {' : '  Set {');
  const common = !map && commonColor.level && (setStyle ??= commonColor('    "\0",').split('\0'));
  const end = Math.min(keys.length, at + context + 1);
  const first = Math.max(0, at - context);
  for (let i = first; i < end; i++) {
    const key = map ? keys[i] : visible[i - first];
    if (map) {
      const prefix = key + ' => ';
      const line = prefix + primitive(a.get(key)) + ',';
      if (i === at) {
        body += '\n' + aColor('-   ' + line) + '\n' + bColor('+   ' + prefix + primitive(b.get(key)) + ',');
      } else body += '\n' + commonColor('    ' + line);
    } else if (i !== at && !key.includes('\x1b')) {
      body += common ? '\n' + common[0] + key + common[1] : '\n    "' + key + '",';
    } else {
      const line = '  "' + key + '",';
      if (i !== at) body += '\n' + commonColor('  ' + line);
      else body += '\n' + (a.size > b.size ? aColor('- ' + line) : bColor('+ ' + line));
    }
  }
  if (!tail) body += '\n' + commonColor('  }');
  return {body, start, tail};
}

function primitive(value) {
  if (typeof value === 'number') return Object.is(value, -0) ? '-0' : String(value);
  if (typeof value === 'string' && !/["\\\n]/.test(value)) return '"' + value + '"';
}

// A single-line entry can never match the collection's unindented braces.
function lines(collection) {
  if (!collection.size || 'toJSON' in collection) return;
  const map = collection instanceof Map;
  const result = [map ? 'Map {' : 'Set {'];
  for (const item of collection) {
    const key = primitive(map ? item[0] : item);
    if (key === undefined) return;
    if (map) {
      const value = primitive(item[1]);
      if (value === undefined) return;
      result.push('  ' + key + ' => ' + value + ',');
    } else {
      result.push('  ' + key + ',');
    }
  }
  result.push('}');
  return result;
}

function collectionDiff(a, b) {
  const left = lines(a);
  if (!left) return;
  const right = lines(b);
  if (!right) return;

  let first = 0;
  while (first < left.length && left[first] === right[first]) first++;
  let i = left.length,
    j = right.length;
  if (first === i && first === j) return;
  while (i > first && j > first && left[i - 1] === right[j - 1]) {
    i--;
    j--;
  }

  // Two nonempty spans can contain a better alignment unless both are singletons.
  if (i > first && j > first && (i > first + 1 || j > first + 1)) return;
  const diff = [];
  for (let k = 0; k < first; k++) diff.push([0, left[k]]);
  for (let k = first; k < i; k++) diff.push([-1, left[k]]);
  for (let k = first; k < j; k++) diff.push([1, right[k]]);
  for (let k = j; k < right.length; k++) diff.push([0, right[k]]);
  return diff;
}

function sortMap(map) {
  const entries = [...map];
  if (
    isMap(map) &&
    Object.getPrototypeOf(map) === Map.prototype &&
    !Object.hasOwn(map, Symbol.iterator) &&
    Map.prototype[Symbol.iterator] === Map.prototype.entries &&
    entries.every(entry => typeof entry[0] === 'number' && typeof entry[1] === 'number')
  ) {
    // Numeric keys are unique and cannot contain the comma in Jest's key,value sort.
    entries.sort((a, b) => (a[0] + ',' < b[0] + ',' ? -1 : 1));
  } else entries.sort();
  return new Map(entries);
}

module.exports = {sortMap, collectionDiff, compactCollection};

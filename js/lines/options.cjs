'use strict';

const {isProxy} = require('node:util').types;
const {sameShape} = require('../shapes.cjs');
const compact = {expand: false};

module.exports = function compactOptions(options) {
  if (
    !options ||
    'value' in Object.prototype ||
    'compareKeys' in Object.prototype ||
    'contextLines' in Object.prototype
  )
    return false;
  if (sameShape?.(compact, options)) return options.expand === false;
  if (
    isProxy(options) ||
    Object.getPrototypeOf(options) !== Object.prototype ||
    Reflect.ownKeys(options).length !== 1
  )
    return false;
  const expand = Object.getOwnPropertyDescriptor(options, 'expand');
  return expand?.enumerable && expand.value === false;
};

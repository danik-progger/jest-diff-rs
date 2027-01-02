'use strict';
/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

const controls = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g;
const escapes = Array.from({length: 160}, (_, code) => '\\x' + code.toString(16).padStart(2, '0'));
escapes[8] = '\\b';
escapes[12] = '\\f';
escapes[11] = '\\v';

function escapeControlCharacters(str) {
  if (typeof str !== 'string') return str.replaceAll(controls, c => escapes[c.charCodeAt(0)]);
  let from = 0;
  let result = '';
  controls.lastIndex = 0;
  while (controls.test(str)) {
    const at = controls.lastIndex - 1;
    result += str.slice(from, at) + escapes[str.charCodeAt(at)];
    from = at + 1;
  }
  return from ? result + str.slice(from) : str;
}

module.exports = {escapeControlCharacters};

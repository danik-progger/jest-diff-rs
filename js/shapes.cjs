'use strict';

const {existsSync} = require('node:fs');
const binary = __dirname + '/../build/shapes-' + process.versions.modules + '.node';
const {match, plainLines} = existsSync(binary) ? require(binary) : {};
const packed = [{}];

function uniformRows(a, b, keys) {
  if (!match || keys.length > 10 || keys.some(key => /^\d/.test(key))) return false;
  // A dictionary-mode input cannot establish the layout of another row.
  const sample = JSON.parse('{' + keys.map(key => JSON.stringify(key) + ':null').join(',') + '}');
  return match(packed, a, b, sample);
}

module.exports = uniformRows;

module.exports.packedPair = (a, b) => match && match(packed, a, b);
module.exports.plainLines = plainLines;

'use strict';

const {existsSync} = require('node:fs');
const binary = __dirname + '/../build/shapes-' + process.versions.modules + '.node';
const native = existsSync(binary) ? require(binary) : {};
const {match} = native;
const packed = [{}];

function uniformRows(a, b, keys) {
  if (!match || keys.length > 10 || keys.some(key => /^\d/.test(key))) return false;
  // A dictionary-mode input cannot establish the layout of another row.
  const sample = JSON.parse('{' + keys.map(key => JSON.stringify(key) + ':null').join(',') + '}');
  return match(packed, a, b, sample);
}

module.exports = uniformRows;
module.exports.packedPair = (a, b) => match && match(packed, a, b);
module.exports.setWindow = native.setWindow;
module.exports.plainLines = native.plainLines;
module.exports.plainDistinctNeighbors = native.plainDistinctNeighbors;
module.exports.disjointBlocks = native.disjointBlocks;
module.exports.sameShape = native.sameShape;
module.exports.createSingle = native.createSingle;
module.exports.cloneParts = native.cloneParts;
module.exports.rotation = native.rotation;
module.exports.verifyInsertion = native.verifyInsertion;
module.exports.plainPeriod = native.plainPeriod;
module.exports.createWindow = native.createWindow;
module.exports.fillEscaped = native.fillEscaped;
module.exports.createHighlight = native.createHighlight;
module.exports.plainPair = native.plainPair;

// Prefix each separator with its length so the native loop only copies bytes.
module.exports.patchFormat = function patchFormat(text) {
  return text.split('\0').map(s => String.fromCharCode(s.length) + s).join('');
};

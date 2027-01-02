'use strict';

function periodicAlignment({check}) {
  const compact = {expand: false};
  for (const period of [2, 5, 15]) {
    for (const change of ['valid', 'collision', 'hidden', 'control', 'width', 'different']) {
      const a = Array.from({length: 400}, (_, i) => 'repeated message ' + String(i % period).padStart(2, '0'));
      if (change === 'collision') {
        for (let i = 1; i < a.length; i += period) a[i] = a[0];
      }
      if (change === 'control') a[0] = '\x01' + a[0].slice(1);
      if (change === 'hidden') a[311] = 'x'.repeat(a[0].length);
      if (change === 'width') a[217] += '!';
      const b = a.map((s, i) => i % (2 * period) ? s : a[i + 1]);
      if (change === 'different') b[222] = 'other';
      check('diffLinesUnified', a, b, compact);
      check('diffLinesUnified', a.slice(), b.slice(), compact);
    }
  }
  for (const width of [64, 65]) {
    const a = Array.from({length: 1024}, (_, i) => String(i % 4).padStart(width, 'x'));
    const b = a.map((line, i) => i % 8 ? line : a[i + 1]);
    check('diffLinesUnified', a, b, compact);
    check('diffLinesUnified', a.slice(), b.slice(), compact);
    a[1023] = b[1023] = '東' + a[1023].slice(1);
    check('diffLinesUnified', a, b, compact);
  }
  for (const values of [['ab', 'c', ''], ['x', 'xy', '🌎'], ['\x01', '\\x01', '']]) {
    const period = values.map(value => value && 'long repeated message ' + value);
    const a = Array.from({length: 301}, (_, i) => period[i % period.length]);
    const b = a.map((line, i) => i % 9 ? line : a[i + 1]);
    const options = {expand: false, includeChangeCounts: true};
    check('diffLinesUnified', a, b, options);
    // The joined text stays identical when a boundary moves.
    a[150] = period[0].slice(0, -1);
    a[151] = period[0].slice(-1) + period[1];
    check('diffLinesUnified', a, b, options);
    a[150] = 'z'.repeat(period[0].length);
    a[151] = period[1];
    check('diffLinesUnified', a, b, options);
  }
}

module.exports = {periodicAlignment};

module.exports = {
  process(code) {
    const marker = 'module.exports = __webpack_exports__;';
    if (!code.includes(marker)) throw Error('Expected webpack output');
    return {
      code: code.replace(
        marker,
        marker +
          `
      for (const name of ['cleanupSemantic','constants','escapeControlCharacters','joinAlignedDiffs','normalizeDiffOptions']) {
        for(const [key,val] of Object.entries(__webpack_require__('./src/'+name+'.ts'))) {
          if(!(key in module.exports)) module.exports[key] = val;
        }
      }
   `,
      ),
    };
  },
};

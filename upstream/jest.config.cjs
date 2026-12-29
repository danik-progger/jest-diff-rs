const native = process.env.NATIVE;
const target = native ? require.resolve('..') : require.resolve('jest-diff');
const transforms = {
  '^.+\\.ts$': [
    'babel-jest',
    {presets: [['@babel/preset-env', {targets: {node: 'current'}}], '@babel/preset-typescript']},
  ],
};
if (!native) transforms[target.replaceAll('.', '\\.') + '$'] = '<rootDir>/expose.cjs';

module.exports = {
  transform: transforms,
  transformIgnorePatterns: ['node_modules/(?!jest-diff/)'],
  moduleNameMapper: {
    '^@jest/test-utils$': '<rootDir>/test-utils/src/alignedAnsiStyleSerializer.ts',
    '^\\.\\./$': target,
    '^\\.\\./(diffLines|printDiffs|cleanupSemantic|constants|escapeControlCharacters|joinAlignedDiffs|normalizeDiffOptions)$':
      native ? '<rootDir>/../js/jest/$1.js' : target,
  },
};

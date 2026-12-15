import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'node_modules'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { files: ['**/*.ts'], rules: { 'no-undef': 'off', eqeqeq: 'error' } },
  {
    // The simulation must run without a browser.
    files: ['src/sim/**'],
    rules: {
      'no-restricted-globals': ['error', 'window', 'document', 'performance', 'localStorage', 'navigator'],
      'no-restricted-properties': ['error', { object: 'Math', property: 'random', message: 'Use world.rng.' }],
    },
  },
);

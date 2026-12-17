/**
 * FILE: server/eslint.config.js
 * PURPOSE (plain English): Configures automatic code-quality checks for the backend so mistakes and style issues are caught early.
 * TECHNICAL NOTES: ESLint v9 flat config for Node.js ES modules. Ignores node_modules and coverage outputs.
 */

import js from '@eslint/js';
import globals from 'globals';

export default [
  js.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: {
        ...globals.node,
      },
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'no-console': 'off',
    },
  },
  {
    ignores: ['node_modules/**', 'coverage/**', '**/._*'],
  },
];

/**
 * FILE: server/vitest.config.js
 * PURPOSE (plain English): Configures the backend test runner so it finds real test files and ignores macOS metadata sidecar files.
 * TECHNICAL NOTES: Excludes AppleDouble metadata files (`._*`) that macOS creates on external drives.
 */

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    fileParallelism: false,
    include: ['tests/**/*.test.js'],
    exclude: ['**/._*', '**/node_modules/**'],
  },
});

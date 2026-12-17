/**
 * FILE: client/vite.config.js
 * PURPOSE (plain English): Tells the frontend build tool how to run the React app during development and tests.
 * TECHNICAL NOTES: Configures React plugin, dev server proxy/port 5173, and jsdom environment for Vitest component tests.
 */

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          'query-vendor': ['@tanstack/react-query'],
          'charts-vendor': ['recharts'],
          'dnd-vendor': ['@dnd-kit/core'],
          'motion-vendor': ['framer-motion'],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/testSetup.js',
    include: ['src/**/*.test.{js,jsx}'],
    exclude: ['**/._*', '**/node_modules/**'],
  },
});

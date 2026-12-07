/// <reference types="vitest/config" />
import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Versión visible en «Mi cuenta»: fecha de compilación + commit corto.
const commit = (() => { try { return execSync('git rev-parse --short HEAD').toString().trim(); } catch { return ''; } })();
const date = new Date().toLocaleDateString('sv').replaceAll('-', '.');

export default defineConfig({
  plugins: [react()],
  base: './',
  define: { __APP_VERSION__: JSON.stringify(commit ? `${date} · ${commit}` : date) },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});

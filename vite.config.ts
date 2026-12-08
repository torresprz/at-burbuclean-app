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
  build: {
    rolldownOptions: {
      output: {
        // Librerías aparte: cambian poco y el celular las conserva entre publicaciones;
        // tras un deploy solo se descarga el código de la app.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/, priority: 3 },
            { name: 'supabase', test: /node_modules[\\/](@supabase|iceberg-js|tslib)[\\/]/, priority: 2 },
            { name: 'vendor', test: /node_modules[\\/](zod|@tanstack|@simplewebauthn)[\\/]/, priority: 1 },
          ],
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});

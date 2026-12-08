import { defineConfig, devices } from '@playwright/test';

// Pruebas de punta a punta contra Supabase local (`supabase start`).
// Requieren VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY del stack local.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0, // el flujo cambia la BD: reintentar no empieza de cero
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    ...devices['Pixel 7'],
    baseURL: 'http://127.0.0.1:5173',
    locale: 'es-MX',
    timezoneId: 'America/Mexico_City',
    trace: 'retain-on-failure',
    // En CI se usa el Chrome que ya trae la máquina de GitHub: instalar Chromium con sus
    // paquetes del sistema se llegó a trabar más de 15 minutos en los espejos de Ubuntu.
    ...(process.env.CI ? { channel: 'chrome' } : {}),
  },
  webServer: {
    command: 'npm run build && npx vite preview --host 127.0.0.1 --port 5173 --strictPort',
    url: 'http://127.0.0.1:5173',
    timeout: 180_000,
    reuseExistingServer: !process.env.CI,
  },
});

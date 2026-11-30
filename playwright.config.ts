import { defineConfig, devices } from '@playwright/test';

/**
 * Testes ponta a ponta contra o app Laravel rodando (Sail: http://localhost:8000). Usam os dados do banco de
 * desenvolvimento (usuários do seed com a senha SEED_SENHA do .env). Rodar: `npm run test:e2e`.
 */
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: { baseURL: process.env.E2E_URL ?? 'http://localhost:8000', trace: 'retain-on-failure', locale: 'pt-BR' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] }, testIgnore: /celular/ },
    { name: 'celular', use: { ...devices['Pixel 7'] }, testMatch: /celular/ },
  ],
});

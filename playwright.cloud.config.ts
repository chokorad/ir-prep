import {defineConfig} from '@playwright/test';

export default defineConfig({
  testDir: './tests/cloud',
  outputDir: './test-results/cloud',
  timeout: 90000,
  expect: {timeout: 15000},
  use: {baseURL: 'http://127.0.0.1:5174', channel: process.env.PW_CHANNEL || 'chrome', trace: 'retain-on-failure'},
  webServer: {
    command: 'npm run dev -- --port 5174 --strictPort', url: 'http://127.0.0.1:5174',
    env: {
      VITE_FIREBASE_API_KEY: 'demo-key', VITE_FIREBASE_AUTH_DOMAIN: 'demo-ir-prep.firebaseapp.com',
      VITE_FIREBASE_PROJECT_ID: 'demo-ir-prep',
      VITE_FIREBASE_APP_ID: 'demo-app', VITE_FIREBASE_OWNER_EMAIL: 'owner@example.invalid',
      VITE_FIREBASE_EMULATORS: 'true',
    },
  },
});


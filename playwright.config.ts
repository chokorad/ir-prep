import {defineConfig} from '@playwright/test';
const port = Number(process.env.PW_PORT || 4173);
const baseURL = 'http://127.0.0.1:' + port;
export default defineConfig({
  testDir: './tests/e2e',
  outputDir: './test-results/e2e',
  use: {baseURL, channel: process.env.PW_CHANNEL || 'chrome', trace: 'retain-on-failure'},
  webServer: {command: 'npm run preview -- --port ' + port + ' --strictPort', url: baseURL, reuseExistingServer: false},
});


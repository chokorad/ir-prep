import {defineConfig} from '@playwright/test';
export default defineConfig({
  testDir:'./tests/live',outputDir:'./test-results/live',
  use:{baseURL:'http://127.0.0.1:5178',channel:process.env.PW_CHANNEL||'chrome',trace:'retain-on-failure'},
  webServer:{command:'npm run dev -- --port 5178 --strictPort',url:'http://127.0.0.1:5178',
    env:{VITE_FIREBASE_API_KEY:'',VITE_FIREBASE_PROJECT_ID:'',VITE_FIREBASE_APP_ID:'',VITE_FIREBASE_OWNER_EMAIL:'',VITE_FIREBASE_AUTH_DOMAIN:''}},
});

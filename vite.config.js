import {defineConfig} from 'vite';
import app from './package.json';

const build = process.env.GITHUB_RUN_NUMBER;
const appVersion = build ? `v${app.version} · Comp. ${build}` : `v${app.version} · Local`;

export default defineConfig({
  define: {'import.meta.env.VITE_APP_VERSION': JSON.stringify(appVersion)},
});

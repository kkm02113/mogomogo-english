import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import base from '../../playwright.config';

export default defineConfig({
  ...base,
  testDir: '.',
  testMatch: 'pilot.spec.ts',
  outputDir: '../../outputs/w10a/manual',
  reporter: 'list',
  timeout: 0,
  webServer: { ...base.webServer!, cwd: fileURLToPath(new URL('../../', import.meta.url)) },
  use: { ...base.use, headless: false, trace: 'off', screenshot: 'off', video: 'off' },
});

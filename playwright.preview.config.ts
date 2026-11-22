import { defineConfig } from '@playwright/test';
import base from './playwright.config';

const baseURL = 'http://localhost:3012';

export default defineConfig({
  ...base,
  testDir: './tests/preview',
  testMatch: '*.e2e.ts',
  outputDir: 'outputs/mock-preview/test-results',
  reporter: 'list',
  use: { ...base.use, baseURL },
  webServer: {
    ...base.webServer!,
    command: 'npm run start -- --hostname localhost --port 3012',
    url: baseURL,
    env: {
      VERCEL_ENV: 'preview',
      MOGOMOGO_MOCK_PREVIEW: '1',
      NEXT_TELEMETRY_DISABLED: '1',
    },
  },
});

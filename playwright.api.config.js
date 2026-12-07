// playwright.api.config.js
// API test suite (@playwright/test runner). Separate from the Cucumber UI suite
// (cucumber.js) and from playwright.config.js, which the UI suite does not use as a runner.
//
//   npm run test:api                      all API specs
//   npm run test:api:customer-support     @customer-support only
//   npm run test:api:smoke                @api-smoke only
//   TEST_ENV=testing|production, LEADMANAGER_API_URL=… to point elsewhere

const { defineConfig } = require('@playwright/test');
const env = require('./config/env');

const isCI = process.env.CI === 'true';

module.exports = defineConfig({
  testDir: './api-tests/specs',
  testMatch: '**/*.spec.js',
  globalSetup: require.resolve('./api-tests/setup/global-setup.js'),
  outputDir: './test-results/api',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  workers: isCI ? 2 : 4,
  reporter: [
    ['list'],
    ['html', { outputFolder: 'reports/api-report', open: 'never' }],
    ['junit', { outputFile: 'reports/api-junit.xml' }],
  ],
  use: {
    baseURL: env.leadmanagerApi,
  },
  projects: [{ name: `api-${env.name}` }],
});

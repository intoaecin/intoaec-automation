// api-tests/setup/global-setup.js
// Logs in once per role through the Admin UI and stores the NextAuth IdToken
// (the exact Bearer token the UI sends to Leadmanager). Cached tokens with
// more than 30 minutes left are reused, so reruns skip the browser.

const { chromium, request } = require('@playwright/test');
const env = require('../../config/env');
const LoginPage = require('../../pages/admin/auth/LoginPage');
const { configuredRoles, isFresh, readToken, writeToken } = require('../support/tokenStore');
const { ensureCustomerSupportCatalogs } = require('./preconditions');

function assertEnvironmentAllowed() {
  if (env.name === 'production' && process.env.API_ALLOW_PRODUCTION !== 'true') {
    throw new Error(
      '[api-auth] API tests create and delete data. Refusing TEST_ENV=production ' +
        'unless API_ALLOW_PRODUCTION=true is set.',
    );
  }
}

/** Fail fast with a clear message when the environment is down (instead of a locator timeout). */
async function assertEnvironmentReachable() {
  const ctx = await request.newContext();
  try {
    const checks = [
      ['Admin app', () => ctx.get(`${env.admin}/auth/signIn`, { timeout: 30_000 })],
      // No token → Leadmanager must answer 401, which proves the API is up.
      ['Leadmanager API', () => ctx.post(`${env.leadmanagerApi}/customer-support-tickets`, { data: {}, timeout: 30_000 })],
    ];
    for (const [name, call] of checks) {
      const res = await call().catch((e) => ({ status: () => 0, error: e }));
      if (res.status() === 0 || res.status() >= 500) {
        throw new Error(
          `[api-env] ${name} is unavailable on TEST_ENV=${env.name} ` +
            `(${res.status() || res.error?.message}). Check the environment and retry.`,
        );
      }
    }
  } finally {
    await ctx.dispose();
  }
}

async function loginAndFetchToken(browser, email, password) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  try {
    await new LoginPage(page).ensureAuthenticated(email, password);
    const response = await page.request.get(`${env.admin}/api/auth/session`);
    if (!response.ok()) {
      throw new Error(`/api/auth/session returned ${response.status()}`);
    }
    const session = await response.json();
    if (!session?.IdToken) {
      throw new Error('Session has no IdToken — login did not complete.');
    }
    return session.IdToken;
  } finally {
    await context.close().catch(() => {});
  }
}

module.exports = async function globalSetup() {
  assertEnvironmentAllowed();
  await assertEnvironmentReachable();

  const roles = Object.entries(configuredRoles());
  const stale = roles.filter(([role, { email }]) => !isFresh(readToken(role), email));

  if (stale.length === 0) {
    console.log(`[api-auth] Reusing cached tokens for: ${roles.map(([r]) => r).join(', ')}`);
  } else {
    await loginRoles(stale);
  }

  await ensureCustomerSupportCatalogs();
};

async function loginRoles(stale) {
  const headed = process.env.HEADED === 'true' && process.env.CI !== 'true';
  const browser = await chromium.launch({ headless: !headed });
  try {
    for (const [role, { email, password }] of stale) {
      console.log(`[api-auth] Logging in as ${role} (${env.name})`);
      const idToken = await loginAndFetchToken(browser, email, password);
      writeToken(role, email, idToken);
    }
  } finally {
    await browser.close().catch(() => {});
  }
}

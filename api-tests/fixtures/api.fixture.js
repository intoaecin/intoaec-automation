// api-tests/fixtures/api.fixture.js
// Shared fixtures for every API spec. Import { test, expect } from here, not from @playwright/test.
//
// Worker scope (usable in beforeAll):  session, api, csClients, tickets, statuses, priorities, tags, leads, workerCleanup
// Test scope:                          cleanup, unauthApi, apiAs(role)
// Auto:                                apiCallLog — attaches the API calls of a failed test to the report

const base = require('@playwright/test');
const env = require('../../config/env');
const { readToken, requireToken } = require('../support/tokenStore');
const callLog = require('../support/callLog');
const { CleanupRegistry } = require('../support/CleanupRegistry');
const { TicketsClient } = require('../clients/customer-support/TicketsClient');
const { CatalogClient } = require('../clients/customer-support/CatalogClient');
const { LeadsClient } = require('../clients/leads/LeadsClient');

const JSON_HEADERS = { 'Content-Type': 'application/json', Accept: 'application/json' };

function newContext(playwright, idToken) {
  return playwright.request.newContext({
    baseURL: env.leadmanagerApi,
    extraHTTPHeaders: idToken ? { ...JSON_HEADERS, Authorization: `Bearer ${idToken}` } : JSON_HEADERS,
  });
}

function customerSupportClients(request) {
  return {
    tickets: new TicketsClient(request),
    statuses: new CatalogClient(request, 'status'),
    priorities: new CatalogClient(request, 'priority'),
    tags: new CatalogClient(request, 'tag'),
  };
}

async function runCleanup(registry, label) {
  const failures = await registry.run();
  if (failures.length) {
    console.warn(`[api-cleanup] ${label} could not remove:\n  ${failures.join('\n  ')}`);
  }
  return failures;
}

const test = base.test.extend({
  // ---------- worker scope ----------
  /** Decoded admin token: { idToken, claims: { sub, 'custom:organization_id', … } } */
  session: [async ({}, use) => use(requireToken('admin')), { scope: 'worker' }],

  api: [
    async ({ playwright, session }, use) => {
      const context = await newContext(playwright, session.idToken);
      await use(context);
      await context.dispose();
    },
    { scope: 'worker' },
  ],

  csClients: [async ({ api }, use) => use(customerSupportClients(api)), { scope: 'worker' }],
  tickets: [async ({ csClients }, use) => use(csClients.tickets), { scope: 'worker' }],
  statuses: [async ({ csClients }, use) => use(csClients.statuses), { scope: 'worker' }],
  priorities: [async ({ csClients }, use) => use(csClients.priorities), { scope: 'worker' }],
  tags: [async ({ csClients }, use) => use(csClients.tags), { scope: 'worker' }],
  leads: [async ({ api }, use) => use(new LeadsClient(api)), { scope: 'worker' }],

  /** For data seeded in beforeAll; removed when the worker shuts down. */
  workerCleanup: [
    async ({ csClients }, use) => {
      const registry = new CleanupRegistry(csClients);
      await use(registry);
      await runCleanup(registry, 'worker');
    },
    { scope: 'worker' },
  ],

  // ---------- test scope ----------
  /** For data created inside a test; removed right after it. */
  cleanup: async ({ csClients }, use, testInfo) => {
    const registry = new CleanupRegistry(csClients);
    await use(registry);
    const failures = await runCleanup(registry, testInfo.title);
    if (failures.length) {
      testInfo.annotations.push({ type: 'cleanup-failed', description: failures.join('; ') });
    }
  },

  /** Request context without Authorization (401 tests). */
  unauthApi: async ({ playwright }, use) => {
    const context = await newContext(playwright, null);
    await use(context);
    await context.dispose();
  },

  /**
   * Clients for another role ('viewer' | 'creator' | 'editor'), or null when that
   * role is not configured (CS_<ROLE>_EMAIL / CS_<ROLE>_PASSWORD in .env).
   */
  apiAs: async ({ playwright }, use) => {
    const contexts = [];
    await use(async (role) => {
      const entry = readToken(role);
      if (!entry) return null;
      const context = await newContext(playwright, entry.idToken);
      contexts.push(context);
      return { session: entry, ...customerSupportClients(context) };
    });
    await Promise.all(contexts.map((c) => c.dispose()));
  },

  apiCallLog: [
    async ({}, use, testInfo) => {
      callLog.reset();
      await use();
      if (testInfo.status !== testInfo.expectedStatus) {
        await testInfo.attach('api-calls.json', {
          body: JSON.stringify(callLog.snapshot(), null, 2),
          contentType: 'application/json',
        });
      }
    },
    { auto: true },
  ],
});

module.exports = { test, expect: base.expect };

// api-tests/setup/preconditions.js
// Checks the test organization has the data the suite depends on.
// Customer Support: tickets need at least one active status (the backend answers
// "No active customer support status found; seed defaults first" otherwise).
//
// Default: fail fast with instructions. With API_SEED_CS_DEFAULTS=true, load the
// defaults for the logged-in organization only — same as the "Load defaults"
// button in Customer Support settings (DUMP_*_DEFAULT with organizationIds = [own org]).

const { request } = require('@playwright/test');
const env = require('../../config/env');
const { requireToken } = require('../support/tokenStore');

const CATALOGS = [
  { name: 'statuses', path: '/customized-customer-support-status', get: 'GET_CUSTOMIZED_CUSTOMER_SUPPORT_STATUSES', dump: 'DUMP_CUSTOMIZED_CUSTOMER_SUPPORT_STATUS_DEFAULT', required: true },
  { name: 'priorities', path: '/customized-customer-support-priority', get: 'GET_CUSTOMIZED_CUSTOMER_SUPPORT_PRIORITIES', dump: 'DUMP_CUSTOMIZED_CUSTOMER_SUPPORT_PRIORITY_DEFAULT', required: false },
  { name: 'tags', path: '/customized-customer-support-tags', get: 'GET_CUSTOMIZED_CUSTOMER_SUPPORT_TAGS', dump: 'DUMP_CUSTOMIZED_CUSTOMER_SUPPORT_TAG_DEFAULT', required: false },
];

async function activeCount(ctx, catalog) {
  const res = await ctx.post(catalog.path, { data: { eventType: catalog.get, isGetAll: false } });
  const json = await res.json().catch(() => ({}));
  return Array.isArray(json.body) ? json.body.filter((r) => r.isActive !== false).length : 0;
}

async function ensureCustomerSupportCatalogs() {
  const { idToken, claims } = requireToken('admin');
  const organizationId = claims['custom:organization_id'];
  const organizationType = claims['custom:organization_type'];
  const seed = process.env.API_SEED_CS_DEFAULTS === 'true';

  const ctx = await request.newContext({
    baseURL: env.leadmanagerApi,
    extraHTTPHeaders: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
  });
  try {
    for (const catalog of CATALOGS) {
      if ((await activeCount(ctx, catalog)) > 0) continue;

      if (!seed) {
        const message =
          `[api-preconditions] The test organization has no active Customer Support ${catalog.name}. ` +
          'Open Customer Support → settings → "Load defaults", or rerun with API_SEED_CS_DEFAULTS=true.';
        if (catalog.required) throw new Error(message);
        console.warn(`${message} Tests that need them will skip.`);
        continue;
      }

      console.log(`[api-preconditions] Loading default Customer Support ${catalog.name} for the test organization`);
      const res = await ctx.post(catalog.path, {
        data: { eventType: catalog.dump, organizationIds: [organizationId], organizationType },
      });
      if (!res.ok() || (await activeCount(ctx, catalog)) === 0) {
        throw new Error(`[api-preconditions] Could not load default ${catalog.name}: ${res.status()} ${await res.text()}`);
      }
    }
  } finally {
    await ctx.dispose();
  }
}

module.exports = { ensureCustomerSupportCatalogs };

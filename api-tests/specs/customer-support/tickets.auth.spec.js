// Customer Support tickets — authentication and feature permissions.
// Auth: Leadmanager/src/handlers/authenticate-middleware.ts
// Permissions: Leadmanager/src/helpers/customer-support-permission.ts
//   ALL = create/edit/delete, CREATOR = create, EDITOR = edit, VIEWER = read only.

const { test, expect } = require('../../fixtures/api.fixture');
const { expectApiOk, expectApiError } = require('../../helpers/assertions');
const { TicketsClient } = require('../../clients/customer-support/TicketsClient');
const { internalTicket } = require('../../data/customerSupport.factory');
const env = require('../../../config/env');

const b64url = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');

/** Same claims as the real token with a changed payload/signature. */
function craftToken(realToken, claimOverrides, signature = 'invalid-signature') {
  const [header, payload] = realToken.split('.');
  const claims = { ...JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')), ...claimOverrides };
  return `${header}.${b64url(claims)}.${signature}`;
}

async function ticketsWithToken(playwright, token) {
  const context = await playwright.request.newContext({
    baseURL: env.leadmanagerApi,
    extraHTTPHeaders: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  });
  return { context, tickets: new TicketsClient(context) };
}

test.describe('Customer Support tickets — authentication', { tag: ['@customer-support', '@security'] }, () => {
  test('CS-API-60 request without a token is rejected', { tag: '@api-smoke' }, async ({ unauthApi }) => {
    const res = await new TicketsClient(unauthApi).list();
    expectApiError(res, 401, { errorText: 'Invalid auth token' });
  });

  test('CS-API-61 malformed token is rejected', async ({ playwright }) => {
    const { context, tickets } = await ticketsWithToken(playwright, 'not-a-jwt');
    try {
      expectApiError(await tickets.list(), 401, { errorText: 'Invalid auth token' });
    } finally {
      await context.dispose();
    }
  });

  test('CS-API-62 expired token is rejected', async ({ playwright, session }) => {
    const expired = craftToken(session.idToken, { exp: Math.floor(Date.now() / 1000) - 60 });
    const { context, tickets } = await ticketsWithToken(playwright, expired);
    try {
      expectApiError(await tickets.list(), 401, { errorText: 'Token expired' });
    } finally {
      await context.dispose();
    }
  });

  test('CS-API-63 token with an invalid signature is rejected', { tag: '@known-defect' }, async ({ playwright, session }) => {
    // KNOWN DEFECT: parseJwt (Leadmanager/src/helpers/crypto.ts) only base64-decodes the
    // payload and never verifies the signature, so a tampered token is accepted.
    // Marked as an expected failure; once the backend verifies signatures this test
    // passes unexpectedly — then remove test.fail().
    test.fail(true, 'Leadmanager does not verify JWT signatures');

    const tampered = craftToken(session.idToken, {});
    const { context, tickets } = await ticketsWithToken(playwright, tampered);
    try {
      expectApiError(await tickets.list({ rowsPerPage: 1 }), 401);
    } finally {
      await context.dispose();
    }
  });

  test('CS-API-64 organization comes from the token, not the body', async ({ tickets, cleanup, session }) => {
    const res = await tickets.create(
      internalTicket({ organizationId: '00000000-0000-4000-8000-000000000000', organizationType: 'SOMETHING_ELSE' }),
    );
    const ticket = expectApiOk(res);
    cleanup.ticket(ticket.ticketId);
    expect(ticket.organizationId).toBe(session.claims['custom:organization_id']);
    expect(ticket.organizationType).toBe(session.claims['custom:organization_type']);
  });
});

test.describe('Customer Support tickets — role permissions', { tag: ['@customer-support', '@permissions'] }, () => {
  const denied = { code: 'CUSTOMER_SUPPORT_PERMISSION_DENIED' };

  test('CS-API-65 VIEWER can list but not create', async ({ apiAs, cleanup }) => {
    const viewer = await apiAs('viewer');
    test.skip(!viewer, 'Set CS_VIEWER_EMAIL / CS_VIEWER_PASSWORD to run');

    expectApiOk(await viewer.tickets.list({ rowsPerPage: 1 }));
    const res = await viewer.tickets.create(internalTicket());
    if (res.status === 200) cleanup.ticket(res.body?.ticketId); // don't leak if the check regresses
    expectApiError(res, 403, denied);
  });

  test('CS-API-66 CREATOR can create but not edit or delete', async ({ apiAs, tickets, cleanup }) => {
    const creator = await apiAs('creator');
    test.skip(!creator, 'Set CS_CREATOR_EMAIL / CS_CREATOR_PASSWORD to run');

    const own = expectApiOk(await creator.tickets.create(internalTicket()));
    cleanup.ticket(own.ticketId); // removed with the admin token

    expectApiError(await creator.tickets.update(own.ticketId, { title: 'edited' }), 403, denied);
    expectApiError(await creator.tickets.delete(own.ticketId), 403, denied);
    expectApiOk(await tickets.getById(own.ticketId));
  });

  test('CS-API-67 EDITOR can edit but not create or delete', async ({ apiAs, tickets, cleanup }) => {
    const editor = await apiAs('editor');
    test.skip(!editor, 'Set CS_EDITOR_EMAIL / CS_EDITOR_PASSWORD to run');

    const ticket = expectApiOk(await tickets.create(internalTicket()));
    cleanup.ticket(ticket.ticketId);

    expectApiOk(await editor.tickets.update(ticket.ticketId, { title: `${ticket.title} (edited)` }));
    expectApiError(await editor.tickets.create(internalTicket()), 403, denied);
    expectApiError(await editor.tickets.delete(ticket.ticketId), 403, denied);
  });
});

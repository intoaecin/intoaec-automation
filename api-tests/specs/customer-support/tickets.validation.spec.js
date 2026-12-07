// Customer Support tickets — request validation, boundaries and routing errors.
// Contract: Leadmanager/src/validations/customer-support-tickets.ts

const crypto = require('crypto');
const { test, expect } = require('../../fixtures/api.fixture');
const { expectApiOk, expectApiError, expectValidationError } = require('../../helpers/assertions');
const { internalTicket } = require('../../data/customerSupport.factory');

test.describe('Customer Support tickets — validation', { tag: ['@customer-support', '@negative'] }, () => {
  test.describe('create', () => {
    test('CS-API-10 linked ticket without leadId is rejected', async ({ tickets }) => {
      expectApiError(await tickets.create({ title: 'no lead', isLinked: true }), 400, {
        code: 'INVALID_REQUEST',
        errorText: 'leadId is required for linked tickets',
      });
      // isLinked defaults to "linked", so omitting both is rejected the same way.
      expectApiError(await tickets.create({ title: 'no lead' }), 400, {
        errorText: 'leadId is required for linked tickets',
      });
    });

    test('CS-API-11 title is required (blank is allowed)', async ({ tickets }) => {
      const { title, ...withoutTitle } = internalTicket();
      expectValidationError(await tickets.create(withoutTitle), 'title');
    });

    test('CS-API-12 contactName is limited to 150 characters', { tag: '@boundary' }, async ({ tickets, cleanup }) => {
      expectValidationError(await tickets.create(internalTicket({ contactName: 'a'.repeat(151) })), 'contactName');

      const atLimit = expectApiOk(await tickets.create(internalTicket({ contactName: 'a'.repeat(150) })));
      cleanup.ticket(atLimit.ticketId);
      expect(atLimit.contactName).toHaveLength(150);
    });

    test('CS-API-13 contactMobile is limited to 30 characters', { tag: '@boundary' }, async ({ tickets, cleanup }) => {
      expectValidationError(await tickets.create(internalTicket({ contactMobile: '1'.repeat(31) })), 'contactMobile');

      const atLimit = expectApiOk(await tickets.create(internalTicket({ contactMobile: '1'.repeat(30) })));
      cleanup.ticket(atLimit.ticketId);
    });

    for (const contactMobile of ['98765abc10', '+91 98765#43210', '9876543210 ext']) {
      test(`CS-API-14 contactMobile rejects "${contactMobile}"`, async ({ tickets }) => {
        expectValidationError(await tickets.create(internalTicket({ contactMobile })), 'contactMobile');
      });
    }

    test('CS-API-15 contactMobile accepts + ( ) - . and spaces', async ({ tickets, cleanup }) => {
      const ticket = expectApiOk(await tickets.create(internalTicket({ contactMobile: '+1 (555) 010-12.34' })));
      cleanup.ticket(ticket.ticketId);
    });

    test('CS-API-16 enum and type checks', async ({ tickets }) => {
      expectValidationError(await tickets.create(internalTicket({ sourceChannel: 'EMAIL' })), 'sourceChannel');
      expectValidationError(await tickets.create(internalTicket({ startDate: 1.5 })), 'startDate');
      expectValidationError(await tickets.create(internalTicket({ leadId: 'not-a-uuid' })), 'leadId');
      expectValidationError(await tickets.create(internalTicket({ assignees: [{ id: 'not-a-uuid', name: 'x' }] })), 'assignees.0.id');
      expectValidationError(await tickets.create(internalTicket({ tags: [{ name: 'missing id' }] })), 'tags.0.id');
    });

    test('CS-API-17 unknown statusId is rejected', async ({ tickets }) => {
      const res = await tickets.create(internalTicket({ statusId: crypto.randomUUID() }));
      expectApiError(res, 400, { code: 'CUSTOMER_SUPPORT_TICKET_CREATION_FAILED' });
      expect(res.message, res.describe()).toMatch(/status not found for this organization/i);
    });
  });

  test.describe('ticketId', () => {
    test('CS-API-18 non-uuid ticketId is rejected on get, update and delete', async ({ tickets }) => {
      expectValidationError(await tickets.getById('123'), 'ticketId');
      expectValidationError(await tickets.update('123', { title: 'x' }), 'ticketId');
      expectValidationError(await tickets.delete('123'), 'ticketId');
    });

    test('CS-API-19 unknown ticketId returns 404 on get, update and delete', async ({ tickets }) => {
      const id = crypto.randomUUID();
      const notFound = { code: 'CUSTOMER_SUPPORT_TICKET_NOT_FOUND' };
      expectApiError(await tickets.getById(id), 404, notFound);
      expectApiError(await tickets.update(id, { title: 'x' }), 404, notFound);
      expectApiError(await tickets.delete(id), 404, notFound);
    });

    test('CS-API-20 update without any field is rejected', async ({ tickets, cleanup }) => {
      const ticket = expectApiOk(await tickets.create(internalTicket()));
      cleanup.ticket(ticket.ticketId);

      expectValidationError(await tickets.update(ticket.ticketId, {}));
    });
  });

  test.describe('list', () => {
    const cases = [
      ['page below 1', { page: 0 }, 'page'],
      ['rowsPerPage below 1', { rowsPerPage: 0 }, 'rowsPerPage'],
      ['rowsPerPage above 200', { rowsPerPage: 201 }, 'rowsPerPage'],
      ['unknown sortOrder', { sortOrder: 'UP' }, 'sortOrder'],
      ['unknown dateField', { dateField: 'UPDATED' }, 'dateField'],
      ['dateTo before dateFrom', { dateFrom: 2_000_000, dateTo: 1_000_000 }, 'dateTo'],
      ['non-uuid priorityIds', { priorityIds: ['abc'] }, 'priorityIds.0'],
      ['unknown sourceChannel', { sourceChannel: 'EMAIL' }, 'sourceChannel'],
    ];
    for (const [name, params, field] of cases) {
      test(`CS-API-21 list rejects ${name}`, async ({ tickets }) => {
        expectValidationError(await tickets.list(params), field);
      });
    }

    test('CS-API-22 rowsPerPage 200 is accepted', { tag: '@boundary' }, async ({ tickets }) => {
      const page = expectApiOk(await tickets.list({ rowsPerPage: 200 }));
      expect(page.items.length).toBeLessThanOrEqual(200);
    });
  });

  test.describe('routing', () => {
    test('CS-API-23 missing eventType', async ({ tickets }) => {
      expectApiError(await tickets.send({ title: 'x' }), 400, { errorText: 'eventType is required.' });
    });

    test('CS-API-24 unknown eventType', async ({ tickets }) => {
      expectApiError(await tickets.send({ eventType: 'DROP_ALL_TICKETS' }), 400, { errorText: 'Invalid eventType.' });
    });
  });
});

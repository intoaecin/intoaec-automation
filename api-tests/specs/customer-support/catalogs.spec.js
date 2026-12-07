// Customer Support catalogs — statuses, priorities and tags.
// Contract: Leadmanager/src/{handlers,application,validations}/customized-customer-support-{status,priority,tags}.ts
// DUMP_*_DEFAULT is deliberately not called: it seeds organizations in bulk.
//
// Runs one test at a time: every status/priority delete renumbers all remaining rows
// of the org in its own transaction, and concurrent deletes in the same org fail with
// *_DELETION_FAILED (backend race — see the API test report).

const crypto = require('crypto');
const { test, expect } = require('../../fixtures/api.fixture');
const { expectApiOk, expectApiError, expectValidationError } = require('../../helpers/assertions');
const { expectCatalogItemShape } = require('../../schemas/customerSupport.schema');
const { internalTicket, uniqueName, randomColor } = require('../../data/customerSupport.factory');

test.describe.configure({ mode: 'default' });

/** fixture name + how a ticket references a catalog row */
const KINDS = [
  { kind: 'status', fixture: 'statuses', ticketRef: (id) => ({ statusId: id }), ticketValue: (t) => t.statusValue },
  { kind: 'priority', fixture: 'priorities', ticketRef: (id) => ({ priorityId: id }), ticketValue: (t) => t.priorityValue },
  { kind: 'tag', fixture: 'tags', ticketRef: (id, name) => ({ tags: [{ id, name }] }), ticketValue: (t) => t.tags?.[0]?.name },
];

for (const { kind, fixture, ticketRef, ticketValue } of KINDS) {
  test.describe(`Customer Support catalog — ${kind}`, { tag: ['@customer-support', `@cs-${kind}`] }, () => {
    /** Adds a row and registers it for cleanup. */
    async function addItem(client, cleanup, extra = {}) {
      const name = uniqueName(kind);
      const row = expectApiOk(await client.add(name, { colorCode: randomColor(), ...extra }), client.code('CREATED'));
      cleanup.catalogItem(kind, client.idOf(row));
      return row;
    }

    test(`CS-API-70 ${kind}: add, list, update, delete`, { tag: '@api-smoke' }, async ({ csClients, cleanup }) => {
      const client = csClients[fixture];
      const row = await addItem(client, cleanup);
      const id = client.idOf(row);
      expectCatalogItemShape(client, row);

      const listed = expectApiOk(await client.list(), client.code('RETRIEVED', true));
      expect(listed.map((r) => client.idOf(r))).toContain(id);

      const newName = uniqueName(`${kind}-renamed`);
      const newColor = randomColor();
      expectApiOk(await client.update([{ id, name: newName, colorCode: newColor }]), client.code('UPDATED'));
      const afterUpdate = expectApiOk(await client.list()).find((r) => client.idOf(r) === id);
      expect(afterUpdate).toMatchObject({ [client.meta.nameField]: newName, colorCode: newColor });

      expectApiOk(await client.delete([id]), client.code('DELETED'));
      cleanup.forgetCatalogItem(kind, id);
      const afterDelete = expectApiOk(await client.list({ isGetAll: true }));
      expect(afterDelete.map((r) => client.idOf(r))).not.toContain(id);
    });

    test(`CS-API-71 ${kind}: duplicate name is rejected`, async ({ csClients, cleanup }) => {
      const client = csClients[fixture];
      const row = await addItem(client, cleanup);
      expectApiError(await client.add(client.nameOf(row)), 400, { code: client.code('ALREADY_EXISTS') });
    });

    test(`CS-API-72 ${kind}: inactive rows are hidden with isGetAll=false`, async ({ csClients, cleanup }) => {
      const client = csClients[fixture];
      const id = client.idOf(await addItem(client, cleanup));
      expectApiOk(await client.update([{ id, isActive: false }]));

      const activeOnly = expectApiOk(await client.list({ isGetAll: false })) ?? [];
      expect(activeOnly.map((r) => client.idOf(r))).not.toContain(id);
      const all = expectApiOk(await client.list({ isGetAll: true }));
      expect(all.find((r) => client.idOf(r) === id)).toMatchObject({ isActive: false });
    });

    test(`CS-API-73 ${kind}: usage follows the tickets that reference it`, async ({ csClients, tickets, cleanup }) => {
      const client = csClients[fixture];
      const row = await addItem(client, cleanup);
      const id = client.idOf(row);

      expect(expectApiOk(await client.checkUsage(id), client.code('USAGE_RETRIEVED'))).toMatchObject({ isUsed: false });

      const ticket = expectApiOk(await tickets.create(internalTicket(ticketRef(id, client.nameOf(row)))));
      cleanup.ticket(ticket.ticketId);
      expect(ticketValue(ticket)).toBe(client.nameOf(row));
      expect(expectApiOk(await client.checkUsage(id))).toMatchObject({ isUsed: true, usageCount: 1 });

      // Soft-deleted tickets no longer count as usage.
      expectApiOk(await tickets.delete(ticket.ticketId));
      cleanup.forgetTicket(ticket.ticketId);
      expect(expectApiOk(await client.checkUsage(id))).toMatchObject({ isUsed: false });
    });

    test(`CS-API-74 ${kind}: validation`, { tag: '@negative' }, async ({ csClients }) => {
      const client = csClients[fixture];
      expectValidationError(await client.post(client.event('ADD', false), {}), client.meta.nameField);
      expectValidationError(await client.delete([]), client.meta.idsField);
      expectValidationError(await client.update([]), client.meta.updateListField);
      // An update row needs at least one field besides the id.
      expectValidationError(await client.update([{ id: crypto.randomUUID() }]));
    });

    test(`CS-API-75 ${kind}: unknown id`, { tag: '@negative' }, async ({ csClients }) => {
      const client = csClients[fixture];
      const id = crypto.randomUUID();
      expectApiError(await client.delete([id]), 400, { code: client.code('NOT_FOUND') });
      expectApiError(await client.checkUsage(id), 404, { code: client.code('NOT_FOUND') });
    });
  });
}

test.describe('Customer Support catalog — effects on tickets', { tag: '@customer-support' }, () => {
  for (const { kind, fixture, ticketRef, ticketValue } of KINDS.filter((k) => k.kind !== 'tag')) {
    test(`CS-API-76 deleting a used ${kind} with reassign moves its tickets`, async ({ csClients, tickets, cleanup }) => {
      const client = csClients[fixture];
      const from = expectApiOk(await client.add(uniqueName(`${kind}-from`)));
      cleanup.catalogItem(kind, client.idOf(from));
      const to = expectApiOk(await client.add(uniqueName(`${kind}-to`)));
      cleanup.catalogItem(kind, client.idOf(to));

      const ticket = expectApiOk(await tickets.create(internalTicket(ticketRef(client.idOf(from)))));
      cleanup.ticket(ticket.ticketId);

      const res = await client.delete([client.idOf(from)], { [client.idOf(from)]: client.idOf(to) });
      expectApiOk(res, client.code('DELETED'));
      cleanup.forgetCatalogItem(kind, client.idOf(from));

      const moved = expectApiOk(await tickets.getById(ticket.ticketId));
      expect(ticketValue(moved)).toBe(client.nameOf(to));
    });
  }

  test('CS-API-77 renaming a tag renames it on tickets; deleting it removes it', async ({ tags, tickets, cleanup }) => {
    const tag = expectApiOk(await tags.add(uniqueName('tag-sync')));
    const tagId = cleanup.catalogItem('tag', tags.idOf(tag));
    const ticket = expectApiOk(await tickets.create(internalTicket({ tags: [{ id: tagId, name: tags.nameOf(tag) }] })));
    cleanup.ticket(ticket.ticketId);

    const renamed = uniqueName('tag-renamed');
    expectApiOk(await tags.update([{ id: tagId, name: renamed }]));
    expect(expectApiOk(await tickets.getById(ticket.ticketId)).tags).toEqual([{ id: tagId, name: renamed }]);

    expectApiOk(await tags.delete([tagId]));
    cleanup.forgetCatalogItem('tag', tagId);
    expect(expectApiOk(await tickets.getById(ticket.ticketId)).tags ?? []).toEqual([]);
  });
});

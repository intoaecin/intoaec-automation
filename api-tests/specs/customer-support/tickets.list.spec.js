// Customer Support tickets — list: search, filters, sort, pagination, date range.
// Every query is scoped with `search: <run-unique marker>` so other data in the
// shared org (and parallel workers) cannot affect the assertions.

const crypto = require('crypto');
const { test, expect } = require('../../fixtures/api.fixture');
const { expectApiOk } = require('../../helpers/assertions');
const { expectTicketPageShape } = require('../../schemas/customerSupport.schema');
const { internalTicket, uniqueName, isTestData, randomPhone, randomUserRef, randomColor } = require('../../data/customerSupport.factory');

const DAY = 24 * 60 * 60 * 1000;

test.describe('Customer Support tickets — list', { tag: '@customer-support' }, () => {
  test.describe.configure({ mode: 'serial' });

  /** Seeded once: A (assigned, tagged, priority), B (reporter, other status), C (plain). */
  const seed = {};

  test.beforeAll(async ({ tickets, tags, statuses, priorities, session, workerCleanup }) => {
    seed.marker = `M${crypto.randomBytes(5).toString('hex')}`;
    seed.startedAt = Date.now();
    seed.phone = randomPhone();
    seed.assignee = randomUserRef('List Assignee');

    const tag = expectApiOk(await tags.add(uniqueName('ListTag'), { colorCode: randomColor() }));
    seed.tagId = workerCleanup.catalogItem('tag', tags.idOf(tag));

    // Only the org's own rows: catalog specs create/delete API-AUTO rows in parallel.
    const usable = (client) => (rows) => rows.filter((r) => r.isActive !== false && !isTestData(client.nameOf(r)));
    const statusRows = usable(statuses)(expectApiOk(await statuses.list()) ?? []);
    const priorityRows = usable(priorities)(expectApiOk(await priorities.list()) ?? []);
    seed.priority = priorityRows[0] ?? null;

    const create = async (label, extra) => {
      const ticket = expectApiOk(
        await tickets.create(internalTicket({ title: `${uniqueName(label)} ${seed.marker}`, ...extra })),
        'CUSTOMER_SUPPORT_TICKET_CREATED',
      );
      workerCleanup.ticket(ticket.ticketId);
      return ticket;
    };

    seed.a = await create('A', {
      contactMobile: seed.phone.formatted,
      assignees: [seed.assignee],
      tags: [{ id: seed.tagId, name: tags.nameOf(tag) }],
      ...(seed.priority ? { priorityId: priorities.idOf(seed.priority) } : {}),
    });
    seed.b = await create('B', {
      reporterUserId: session.claims.sub,
      reporterName: 'API Reporter',
    });
    // A status other than B's default, so the status filter can tell them apart.
    seed.otherStatus = statusRows.find((s) => s.customerSupportStatusValue !== seed.b.statusValue) ?? null;
    seed.c = await create('C', seed.otherStatus ? { statusId: statuses.idOf(seed.otherStatus) } : {});
    seed.all = [seed.a, seed.b, seed.c];
  });

  const ids = (page) => page.items.map((t) => t.ticketId);
  const list = async (tickets, params = {}) =>
    expectApiOk(await tickets.list({ search: seed.marker, rowsPerPage: 50, ...params }), 'CUSTOMER_SUPPORT_TICKETS_RETRIEVED');

  test('CS-API-30 search by title marker returns exactly the seeded tickets', { tag: '@api-smoke' }, async ({ tickets }) => {
    const page = await list(tickets);

    expectTicketPageShape(page);
    expect(page.total).toBe(3);
    expect(ids(page).sort()).toEqual(seed.all.map((t) => t.ticketId).sort());
  });

  test('CS-API-31 search by serial', async ({ tickets }) => {
    const page = expectApiOk(await tickets.list({ search: seed.b.ticketSerial }));
    expect(ids(page)).toContain(seed.b.ticketId);
  });

  test('CS-API-32 search by phone digits ignores formatting', async ({ tickets }) => {
    const page = expectApiOk(await tickets.list({ search: seed.phone.digits }));
    expect(ids(page)).toContain(seed.a.ticketId);
  });

  test('CS-API-33 search with surrounding spaces is trimmed', async ({ tickets }) => {
    const page = expectApiOk(await tickets.list({ search: `  ${seed.marker}  `, rowsPerPage: 50 }));
    expect(page.total).toBe(3);
  });

  test('CS-API-34 search with no match returns an empty page', { tag: '@negative' }, async ({ tickets }) => {
    const res = await tickets.list({ search: `nomatch-${crypto.randomUUID()}` });
    const page = expectApiOk(res, 'CUSTOMER_SUPPORT_TICKETS_NOT_FOUND');
    expect(page).toMatchObject({ items: [], total: 0 });
  });

  test('CS-API-35 filter by status value', async ({ tickets }) => {
    test.skip(!seed.otherStatus, 'Organization has a single customer support status');
    const page = await list(tickets, { statusValues: [seed.otherStatus.customerSupportStatusValue] });
    expect(ids(page)).toEqual([seed.c.ticketId]);
  });

  test('CS-API-36 filter by priority id', async ({ tickets, priorities }) => {
    test.skip(!seed.priority, 'Organization has no customer support priorities');
    const page = await list(tickets, { priorityIds: [priorities.idOf(seed.priority)] });
    expect(ids(page)).toContain(seed.a.ticketId);
    for (const t of page.items) expect(t.priorityId).toBe(priorities.idOf(seed.priority));
  });

  test('CS-API-37 filter by tag id', async ({ tickets }) => {
    const page = await list(tickets, { tagIds: [seed.tagId] });
    expect(ids(page)).toEqual([seed.a.ticketId]);
  });

  test('CS-API-38 filter by assignee and by UNASSIGNED', async ({ tickets }) => {
    const assigned = await list(tickets, { assigneeUserIds: [seed.assignee.id] });
    expect(ids(assigned)).toEqual([seed.a.ticketId]);

    const unassigned = await list(tickets, { assigneeUserIds: ['UNASSIGNED'] });
    expect(ids(unassigned).sort()).toEqual([seed.b.ticketId, seed.c.ticketId].sort());
  });

  test('CS-API-39 filter by reporter and by NO_REPORTER', async ({ tickets, session }) => {
    const reported = await list(tickets, { reporterUserIds: [session.claims.sub] });
    expect(ids(reported)).toEqual([seed.b.ticketId]);

    const noReporter = await list(tickets, { reporterUserIds: ['NO_REPORTER'] });
    expect(ids(noReporter).sort()).toEqual([seed.a.ticketId, seed.c.ticketId].sort());
  });

  test('CS-API-40 combined filters are ANDed', async ({ tickets }) => {
    const page = expectApiOk(
      await tickets.list({ search: seed.marker, tagIds: [seed.tagId], assigneeUserIds: ['UNASSIGNED'] }),
    );
    expect(page.total).toBe(0);
  });

  test('CS-API-41 isLinked=false returns the internal tickets', async ({ tickets }) => {
    const page = await list(tickets, { isLinked: false });
    expect(page.total).toBe(3);
  });

  test('CS-API-42 sort by created date, newest first by default', async ({ tickets }) => {
    const created = seed.all.map((t) => t.ticketId);
    const defaultOrder = ids(await list(tickets));
    const desc = ids(await list(tickets, { sortOrder: 'DESC' }));
    const asc = ids(await list(tickets, { sortOrder: 'ASC' }));

    expect(asc).toEqual(created);
    expect(desc).toEqual([...created].reverse());
    expect(defaultOrder).toEqual(desc);
  });

  test('CS-API-43 pagination has no gaps or duplicates', async ({ tickets }) => {
    const p1 = expectApiOk(await tickets.list({ search: seed.marker, rowsPerPage: 2, page: 1 }));
    const p2 = expectApiOk(await tickets.list({ search: seed.marker, rowsPerPage: 2, page: 2 }));
    const p3 = expectApiOk(await tickets.list({ search: seed.marker, rowsPerPage: 2, page: 3 }));

    expect(p1).toMatchObject({ page: 1, rowsPerPage: 2, total: 3 });
    expect(p1.items).toHaveLength(2);
    expect(p2.items).toHaveLength(1);
    expect(p3.items).toHaveLength(0);
    const union = [...ids(p1), ...ids(p2)];
    expect(new Set(union).size).toBe(3);
  });

  test('CS-API-44 created date range includes today and excludes last month', async ({ tickets }) => {
    const now = Date.now();
    const today = await list(tickets, { dateField: 'CREATED', dateFrom: seed.startedAt - 60_000, dateTo: now + 60_000 });
    expect(today.total).toBe(3);

    const lastMonth = expectApiOk(
      await tickets.list({ search: seed.marker, dateField: 'CREATED', dateFrom: now - 60 * DAY, dateTo: now - 30 * DAY }),
    );
    expect(lastMonth.total).toBe(0);
  });

  test('CS-API-45 deleted tickets disappear from the list', async ({ tickets, workerCleanup }) => {
    const extra = expectApiOk(await tickets.create(internalTicket({ title: `${uniqueName('D')} ${seed.marker}` })));
    workerCleanup.ticket(extra.ticketId);
    expect((await list(tickets)).total).toBe(4);

    expectApiOk(await tickets.delete(extra.ticketId));
    workerCleanup.forgetTicket(extra.ticketId);
    expect((await list(tickets)).total).toBe(3);
  });
});

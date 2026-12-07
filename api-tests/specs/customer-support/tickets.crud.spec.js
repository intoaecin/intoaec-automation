// Customer Support tickets — create / read / update / delete happy paths.
// Contract: Leadmanager/src/application/customer-support-tickets.ts

const { test, expect } = require('../../fixtures/api.fixture');
const { expectApiOk, expectApiError } = require('../../helpers/assertions');
const { expectTicketShape } = require('../../schemas/customerSupport.schema');
const { internalTicket, linkedTicket, uniqueName, isTestData, randomUserRef, randomColor } = require('../../data/customerSupport.factory');

test.describe('Customer Support tickets — CRUD', { tag: '@customer-support' }, () => {
  test('CS-API-01 create internal ticket returns the stored ticket', { tag: '@api-smoke' }, async ({ tickets, cleanup, session }) => {
    const payload = internalTicket();

    const ticket = expectApiOk(await tickets.create(payload), 'CUSTOMER_SUPPORT_TICKET_CREATED');
    cleanup.ticket(ticket.ticketId);

    expectTicketShape(ticket);
    expect(ticket).toMatchObject({
      title: payload.title,
      isLinked: false,
      contactName: payload.contactName,
      contactMobile: payload.contactMobile,
      sourceChannel: 'ADMIN',
      organizationId: session.claims['custom:organization_id'],
      createdByUserId: session.claims.sub,
    });
    expect(ticket.leadId ?? null).toBeNull();
  });

  test('CS-API-02 blank title falls back to the ticket serial', async ({ tickets, cleanup }) => {
    const ticket = expectApiOk(await tickets.create(internalTicket({ title: '' })), 'CUSTOMER_SUPPORT_TICKET_CREATED');
    cleanup.ticket(ticket.ticketId);

    expect(ticket.title).toBe(ticket.ticketSerial);
  });

  test('CS-API-03 serials are unique and increasing', async ({ tickets, cleanup }) => {
    const first = expectApiOk(await tickets.create(internalTicket()));
    cleanup.ticket(first.ticketId);
    const second = expectApiOk(await tickets.create(internalTicket()));
    cleanup.ticket(second.ticketId);

    expect(second.ticketSerial).not.toBe(first.ticketSerial);
    expect(second.ticketNumber).toBeGreaterThan(first.ticketNumber);
  });

  test('CS-API-04 create linked ticket copies the contact from the lead', async ({ tickets, leads, cleanup }) => {
    const lead = await leads.findAny();
    test.skip(!lead, 'No lead in this organization to link a ticket to');

    const ticket = expectApiOk(await tickets.create(linkedTicket(lead.leadId)), 'CUSTOMER_SUPPORT_TICKET_CREATED');
    cleanup.ticket(ticket.ticketId);

    expect(ticket).toMatchObject({ isLinked: true, leadId: lead.leadId });
    expect(ticket).toHaveProperty('leadName');
    if (lead.leadName) expect(ticket.contactName).toBe(lead.leadName.trim());
  });

  test('CS-API-05 get by id returns the same ticket', { tag: '@api-smoke' }, async ({ tickets, cleanup }) => {
    const created = expectApiOk(await tickets.create(internalTicket()));
    cleanup.ticket(created.ticketId);

    const fetched = expectApiOk(await tickets.getById(created.ticketId), 'CUSTOMER_SUPPORT_TICKET_RETRIEVED');

    expectTicketShape(fetched);
    expect(fetched).toMatchObject({
      ticketId: created.ticketId,
      ticketSerial: created.ticketSerial,
      title: created.title,
      statusValue: created.statusValue,
      contactName: created.contactName,
    });
  });

  test('CS-API-06 update title, status, priority, tags, assignees and dates', async ({ tickets, statuses, priorities, tags, cleanup }) => {
    const created = expectApiOk(await tickets.create(internalTicket()));
    cleanup.ticket(created.ticketId);

    const tag = expectApiOk(await tags.add(uniqueName('Tag'), { colorCode: randomColor() }), 'CUSTOMIZED_CS_TAG_CREATED');
    cleanup.catalogItem('tag', tags.idOf(tag));

    // Only the org's own rows: catalog specs create/delete API-AUTO rows in parallel.
    const statusRows = (expectApiOk(await statuses.list()) ?? []).filter((s) => !isTestData(statuses.nameOf(s)));
    const otherStatus = statusRows.find((s) => s.isActive !== false && statuses.idOf(s) !== created.statusId);
    const priority = (expectApiOk(await priorities.list()) ?? []).find(
      (p) => p.isActive !== false && !isTestData(priorities.nameOf(p)),
    );
    const assignees = [randomUserRef('Assignee A'), randomUserRef('Assignee B')];
    const startDate = Date.now();
    const completionDate = startDate + 3 * 24 * 60 * 60 * 1000;

    const changes = {
      title: uniqueName('Updated'),
      tags: [{ id: tags.idOf(tag), name: tags.nameOf(tag) }],
      assignees,
      startDate,
      completionDate,
      ...(otherStatus ? { statusId: statuses.idOf(otherStatus) } : {}),
      ...(priority ? { priorityId: priorities.idOf(priority) } : {}),
    };

    const updated = expectApiOk(await tickets.update(created.ticketId, changes), 'CUSTOMER_SUPPORT_TICKET_UPDATED');

    expect(updated).toMatchObject({
      ticketId: created.ticketId,
      title: changes.title,
      tags: changes.tags,
      assignees,
      // Legacy single-assignee columns mirror the first assignee.
      assigneeUserId: assignees[0].id,
      assigneeName: assignees[0].name,
    });
    expect(Number(updated.startDate)).toBe(startDate);
    expect(Number(updated.completionDate)).toBe(completionDate);
    if (otherStatus) expect(updated.statusValue).toBe(statuses.nameOf(otherStatus));
    if (priority) expect(updated.priorityValue).toBe(priorities.nameOf(priority));

    // The change is persisted, not just echoed.
    const fetched = expectApiOk(await tickets.getById(created.ticketId));
    expect(fetched.title).toBe(changes.title);
    expect(fetched.assignees).toEqual(assignees);
  });

  test('CS-API-07 clearing assignees leaves the ticket unassigned', async ({ tickets, cleanup }) => {
    const created = expectApiOk(await tickets.create(internalTicket({ assignees: [randomUserRef()] })));
    cleanup.ticket(created.ticketId);

    const updated = expectApiOk(await tickets.update(created.ticketId, { assignees: [] }));

    expect(updated.assignees ?? []).toEqual([]);
    expect(updated.assigneeUserId ?? null).toBeNull();
  });

  test('CS-API-08 delete is a soft delete: gone from get and list', { tag: '@api-smoke' }, async ({ tickets, cleanup }) => {
    const created = expectApiOk(await tickets.create(internalTicket()));
    cleanup.ticket(created.ticketId);

    expectApiOk(await tickets.delete(created.ticketId), 'CUSTOMER_SUPPORT_TICKET_DELETED');
    cleanup.forgetTicket(created.ticketId);

    expectApiError(await tickets.getById(created.ticketId), 404, { code: 'CUSTOMER_SUPPORT_TICKET_NOT_FOUND' });
    const page = expectApiOk(await tickets.list({ search: created.title }));
    expect(page.items.map((t) => t.ticketId)).not.toContain(created.ticketId);

    // A second delete reports not found instead of succeeding again.
    expectApiError(await tickets.delete(created.ticketId), 404, { code: 'CUSTOMER_SUPPORT_TICKET_NOT_FOUND' });
  });
});

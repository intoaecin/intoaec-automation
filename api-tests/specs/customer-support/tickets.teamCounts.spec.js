// Customer Support tickets — GET_TEAM_MEMBER_TICKET_COUNTS.
// Uses freshly generated user ids, so counts start at 0 and parallel tests cannot interfere.

const { test, expect } = require('../../fixtures/api.fixture');
const { expectApiOk } = require('../../helpers/assertions');
const { internalTicket, randomUserRef } = require('../../data/customerSupport.factory');

const countFor = (body, userId) => body.find((row) => row.userId === userId)?.count ?? 0;

test.describe('Customer Support tickets — team member counts', { tag: '@customer-support' }, () => {
  test('CS-API-50 assignee counts follow create, reassign and delete', async ({ tickets, cleanup }) => {
    const alice = randomUserRef('Alice');
    const bob = randomUserRef('Bob');
    const counts = async () => {
      const body = expectApiOk(await tickets.teamMemberCounts([alice.id, bob.id]), 'TEAM_MEMBER_TICKET_COUNTS_RETRIEVED');
      return { alice: Number(countFor(body, alice.id)), bob: Number(countFor(body, bob.id)) };
    };

    expect(await counts()).toEqual({ alice: 0, bob: 0 });

    const t1 = expectApiOk(await tickets.create(internalTicket({ assignees: [alice, bob] })));
    cleanup.ticket(t1.ticketId);
    const t2 = expectApiOk(await tickets.create(internalTicket({ assignees: [alice] })));
    cleanup.ticket(t2.ticketId);
    expect(await counts()).toEqual({ alice: 2, bob: 1 });

    expectApiOk(await tickets.update(t2.ticketId, { assignees: [bob] }));
    expect(await counts()).toEqual({ alice: 1, bob: 2 });

    expectApiOk(await tickets.delete(t1.ticketId));
    cleanup.forgetTicket(t1.ticketId);
    expect(await counts()).toEqual({ alice: 0, bob: 1 });
  });

  test('CS-API-51 reporter counts', async ({ tickets, cleanup }) => {
    const reporter = randomUserRef('Reporter');
    const ticket = expectApiOk(
      await tickets.create(internalTicket({ reporterUserId: reporter.id, reporterName: reporter.name })),
    );
    cleanup.ticket(ticket.ticketId);

    const asReporter = expectApiOk(await tickets.teamMemberCounts([reporter.id], 'REPORTER'));
    expect(Number(countFor(asReporter, reporter.id))).toBe(1);

    const asAssignee = expectApiOk(await tickets.teamMemberCounts([reporter.id], 'ASSIGNEE'));
    expect(Number(countFor(asAssignee, reporter.id))).toBe(0);
  });

  test('CS-API-52 empty userIds returns an empty list', async ({ tickets }) => {
    expect(expectApiOk(await tickets.teamMemberCounts([]))).toEqual([]);
  });
});

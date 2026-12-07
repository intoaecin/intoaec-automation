// api-tests/clients/customer-support/TicketsClient.js
// Leadmanager: Leadmanager/src/handlers/customer-support-tickets.ts

const { BaseApiClient } = require('../BaseApiClient');

const PATH = '/customer-support-tickets';

class TicketsClient extends BaseApiClient {
  constructor(request) {
    super(request, PATH);
  }

  create(payload) {
    return this.post('CREATE_CUSTOMER_SUPPORT_TICKET', payload);
  }

  update(ticketId, changes) {
    return this.post('UPDATE_CUSTOMER_SUPPORT_TICKET', { ticketId, ...changes });
  }

  getById(ticketId) {
    return this.post('GET_CUSTOMER_SUPPORT_TICKET_BY_ID', { ticketId });
  }

  /** Filters: search, statusValues, priorityIds, tagIds, assigneeUserIds, page, rowsPerPage, sortOrder, dateField, dateFrom, dateTo, … */
  list(params = {}) {
    return this.post('GET_CUSTOMER_SUPPORT_TICKETS', params);
  }

  delete(ticketId) {
    return this.post('DELETE_CUSTOMER_SUPPORT_TICKET', { ticketId });
  }

  /** role: 'ASSIGNEE' (default) | 'REPORTER' */
  teamMemberCounts(userIds, role) {
    return this.post('GET_TEAM_MEMBER_TICKET_COUNTS', { userIds, ...(role ? { role } : {}) });
  }
}

module.exports = { TicketsClient, TICKETS_PATH: PATH };

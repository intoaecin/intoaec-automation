// api-tests/clients/leads/LeadsClient.js
// Read-only lead lookup (Leadmanager POST /fetch, GET_LEADS) — same call the
// Create Support Ticket panel makes to list leads/clients.

const { BaseApiClient } = require('../BaseApiClient');

class LeadsClient extends BaseApiClient {
  constructor(request) {
    super(request, '/fetch');
  }

  list({ pageNumber = 1, pageCount = 10, filters = {} } = {}) {
    return this.post('GET_LEADS', { filters, pageNumber, pageCount, sortOrder: 'DESC', sortBy: 'createdAt' });
  }

  /** First lead with an id, or null when the org has none (tests then skip). */
  async findAny() {
    const res = await this.list({ pageCount: 10 });
    const rows = res.status === 200 && Array.isArray(res.body?.result) ? res.body.result : [];
    return rows.find((lead) => lead?.leadId) ?? null;
  }
}

module.exports = { LeadsClient };

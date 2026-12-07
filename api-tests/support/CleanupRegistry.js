// api-tests/support/CleanupRegistry.js
// Tracks what a test (or worker) created and deletes it through the API afterwards.
// Order matters: tickets first, so catalog rows are no longer in use when deleted.

class CleanupRegistry {
  /**
   * @param {{ tickets, statuses, priorities, tags }} clients
   */
  constructor(clients) {
    this.clients = clients;
    this.ticketIds = new Set();
    this.catalog = { tag: new Set(), priority: new Set(), status: new Set() };
  }

  ticket(ticketId) {
    if (ticketId) this.ticketIds.add(ticketId);
    return ticketId;
  }

  /** @param {'status'|'priority'|'tag'} kind */
  catalogItem(kind, id) {
    if (id) this.catalog[kind].add(id);
    return id;
  }

  /** Call after a test deleted something itself, so teardown does not retry it. */
  forgetTicket(ticketId) {
    this.ticketIds.delete(ticketId);
  }

  forgetCatalogItem(kind, id) {
    this.catalog[kind].delete(id);
  }

  /** Returns a list of human-readable failures (empty when everything was removed). */
  async run() {
    const failures = [];

    for (const ticketId of this.ticketIds) {
      const res = await this.clients.tickets.delete(ticketId).catch((e) => ({ status: 0, text: String(e) }));
      if (res.status !== 200 && res.status !== 404) failures.push(`ticket ${ticketId}: ${res.status} ${res.text}`);
    }
    this.ticketIds.clear();

    const byKind = { tag: this.clients.tags, priority: this.clients.priorities, status: this.clients.statuses };
    for (const kind of ['tag', 'priority', 'status']) {
      const ids = [...this.catalog[kind]];
      if (ids.length === 0) continue;
      const res = await byKind[kind].delete(ids).catch((e) => ({ status: 0, text: String(e) }));
      // 400 *_NOT_FOUND means the test already removed them.
      if (res.status !== 200 && !/NOT_FOUND/.test(res.code ?? '')) {
        failures.push(`${kind} ${ids.join(',')}: ${res.status} ${res.text}`);
      }
      this.catalog[kind].clear();
    }

    return failures;
  }
}

module.exports = { CleanupRegistry };

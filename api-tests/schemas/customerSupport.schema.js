// api-tests/schemas/customerSupport.schema.js
// Response shape checks (Leadmanager/src/entity/customer-support-tickets.ts).
// Kept as asymmetric matchers so no schema library is needed.

const { expect } = require('@playwright/test');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TICKET_SERIAL = /^CS\d+$/;

function expectTicketShape(ticket) {
  expect(ticket).toEqual(
    expect.objectContaining({
      ticketId: expect.stringMatching(UUID),
      ticketSerial: expect.stringMatching(TICKET_SERIAL),
      organizationId: expect.stringMatching(UUID),
      organizationType: expect.any(String),
      title: expect.any(String),
      statusValue: expect.any(String),
      isLinked: expect.any(Boolean),
      isActive: true,
    }),
  );
}

function expectTicketPageShape(body) {
  expect(body).toEqual(
    expect.objectContaining({
      items: expect.any(Array),
      total: expect.any(Number),
      page: expect.any(Number),
      rowsPerPage: expect.any(Number),
    }),
  );
}

/** @param {import('../clients/customer-support/CatalogClient').CatalogClient} client */
function expectCatalogItemShape(client, row) {
  expect(row).toEqual(
    expect.objectContaining({
      [client.meta.idField]: expect.stringMatching(UUID),
      [client.meta.nameField]: expect.any(String),
      isActive: expect.any(Boolean),
    }),
  );
}

module.exports = {
  UUID,
  TICKET_SERIAL,
  expectTicketShape,
  expectTicketPageShape,
  expectCatalogItemShape,
};

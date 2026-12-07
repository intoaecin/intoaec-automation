// api-tests/data/customerSupport.factory.js
// Unique, recognisable test data. Everything created by the API suite starts with
// RUN_PREFIX so leftovers are easy to spot (and search) in the shared environment.

const crypto = require('crypto');

const RUN_ID = `${Date.now().toString(36)}${crypto.randomInt(1000)}`;
const RUN_PREFIX = `API-AUTO ${RUN_ID}`;

/** Same shape as CustomerSupportPage.uniqueTitle, plus the run prefix. */
function uniqueName(label = 'CS') {
  return `${RUN_PREFIX} ${label} ${Date.now().toString(36)}${crypto.randomInt(1000)}`;
}

/** True for rows created by any API test run (never pick those as shared fixtures). */
function isTestData(name) {
  return String(name ?? '').startsWith('API-AUTO ');
}

/** 10 random digits, formatted the way users type it. */
function randomPhone() {
  const digits = String(crypto.randomInt(10 ** 9, 10 ** 10));
  return { formatted: `+1 (${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`, digits };
}

function randomUserRef(name = 'API Auto User') {
  return { id: crypto.randomUUID(), name: `${name} ${RUN_ID}` };
}

function randomColor() {
  return `#${crypto.randomInt(0x1000000).toString(16).padStart(6, '0')}`;
}

/** Internal ticket: no lead, contact typed by hand. */
function internalTicket(overrides = {}) {
  const phone = randomPhone();
  return {
    title: uniqueName('Internal'),
    summaryHtml: '<p>Created by the API test suite.</p>',
    isLinked: false,
    contactName: `API Contact ${RUN_ID}`,
    contactMobile: phone.formatted,
    ...overrides,
  };
}

/** Linked ticket: tied to an existing lead (contact copied server-side). */
function linkedTicket(leadId, overrides = {}) {
  return {
    title: uniqueName('Linked'),
    summaryHtml: '<p>Linked ticket created by the API test suite.</p>',
    isLinked: true,
    leadId,
    ...overrides,
  };
}

module.exports = {
  RUN_ID,
  RUN_PREFIX,
  uniqueName,
  isTestData,
  randomPhone,
  randomUserRef,
  randomColor,
  internalTicket,
  linkedTicket,
};

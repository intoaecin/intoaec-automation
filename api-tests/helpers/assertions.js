// api-tests/helpers/assertions.js
// Every failed expect prints the full request/response line (ApiResult.describe()).

const { expect } = require('@playwright/test');

/** 200 + the given response code (when given). Returns the body. */
function expectApiOk(result, code) {
  expect(result.status, result.describe()).toBe(200);
  if (code) expect(result.code, result.describe()).toBe(code);
  return result.body;
}

/**
 * Non-2xx with an optional response code and error text.
 * `errorText` matches json.error (string) or json.error.message (object), case-insensitive substring.
 */
function expectApiError(result, status, { code, errorText } = {}) {
  expect(result.status, result.describe()).toBe(status);
  if (code) expect(result.code, result.describe()).toBe(code);
  if (errorText) {
    const err = result.error;
    const text = typeof err === 'string' ? err : err?.message ?? JSON.stringify(err ?? '');
    expect(text.toLowerCase(), result.describe()).toContain(errorText.toLowerCase());
  }
}

/** Joi validation failure: 400 INVALID_REQUEST, optionally on a specific field path. */
function expectValidationError(result, field) {
  expectApiError(result, 400, { code: 'INVALID_REQUEST' });
  if (field) {
    const paths = (result.error?.details ?? []).map((d) => (d.path ?? []).join('.'));
    expect(paths, result.describe()).toContain(field);
  }
}

module.exports = { expectApiOk, expectApiError, expectValidationError };

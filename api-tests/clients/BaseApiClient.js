// api-tests/clients/BaseApiClient.js
// Leadmanager exposes one POST path per feature; `eventType` in the body picks the
// operation. Clients never throw on non-2xx so negative tests can assert on status.

const callLog = require('../support/callLog');

class ApiResult {
  constructor({ status, json, text, path, request, durationMs }) {
    this.status = status;
    this.json = json;
    this.text = text;
    this.path = path;
    this.request = request;
    this.durationMs = durationMs;
  }

  get code() {
    return this.json?.code;
  }

  get message() {
    return this.json?.message;
  }

  get body() {
    return this.json?.body;
  }

  get error() {
    return this.json?.error;
  }

  /** Short description used as the custom message on failed expects. */
  describe() {
    const eventType = this.request?.eventType ?? '<none>';
    const payload = this.text && this.text.length > 1500 ? `${this.text.slice(0, 1500)}…` : this.text;
    return `POST ${this.path} [${eventType}] → ${this.status}\n${payload}`;
  }
}

class BaseApiClient {
  /**
   * @param {import('@playwright/test').APIRequestContext} request context with baseURL + auth
   * @param {string} path feature path, e.g. '/customer-support-tickets'
   */
  constructor(request, path) {
    this.request = request;
    this.path = path;
  }

  /** POST `{ eventType, ...payload }`. */
  async post(eventType, payload = {}) {
    return this.send({ eventType, ...payload });
  }

  /** POST a raw body (for missing/invalid eventType tests). */
  async send(data) {
    const started = Date.now();
    const response = await this.request.post(this.path, { data, failOnStatusCode: false });
    const text = await response.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      json = undefined;
    }
    const result = new ApiResult({
      status: response.status(),
      json,
      text,
      path: this.path,
      request: data,
      durationMs: Date.now() - started,
    });
    callLog.record(result);
    return result;
  }
}

module.exports = { BaseApiClient, ApiResult };

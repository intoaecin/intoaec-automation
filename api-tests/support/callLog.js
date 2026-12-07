// api-tests/support/callLog.js
// Per-worker log of API calls made during the current test; attached to the
// report when a test fails (see the `apiCallLog` auto fixture).

const MAX_ENTRIES = 50;
let entries = [];

function record(result) {
  entries.push({
    at: new Date().toISOString(),
    path: result.path,
    request: result.request,
    status: result.status,
    durationMs: result.durationMs,
    response: result.json ?? result.text,
  });
  if (entries.length > MAX_ENTRIES) entries = entries.slice(-MAX_ENTRIES);
}

function reset() {
  entries = [];
}

function snapshot() {
  return entries.slice();
}

module.exports = { record, reset, snapshot };

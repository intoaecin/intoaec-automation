// api-tests/support/tokenStore.js
// Bearer tokens for API tests, cached per role in .auth/api-token.<role>.json (gitignored).

const fs = require('fs');
const path = require('path');
const env = require('../../config/env');

const AUTH_DIR = path.join(__dirname, '..', '..', '.auth');
/** Re-login when the cached token has less than this left. */
const MIN_TOKEN_LIFETIME_MS = 30 * 60 * 1000;

function fromEnv(name) {
  const value = process.env[name];
  return value && String(value).trim() ? String(value).trim() : '';
}

/**
 * Roles the suite can log in as. `admin` always exists (falls back to utils/testData).
 * Restricted Customer Support roles are optional: tests needing them skip when unset.
 */
function configuredRoles() {
  const testData = require('../../utils/testData');
  const roles = {
    admin: {
      email: testData.admin.validUser.email,
      password: testData.admin.validUser.password,
    },
  };
  for (const role of ['viewer', 'creator', 'editor']) {
    const key = `CS_${role.toUpperCase()}`;
    const email = fromEnv(`${key}_EMAIL`);
    const password = fromEnv(`${key}_PASSWORD`);
    if (email && password) roles[role] = { email, password };
  }
  return roles;
}

function decodeJwt(token) {
  const part = String(token || '').split('.')[1];
  if (!part) throw new Error('Not a JWT');
  return JSON.parse(Buffer.from(part.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
}

function tokenFile(role) {
  return path.join(AUTH_DIR, `api-token.${env.name}.${role}.json`);
}

function readToken(role) {
  const file = tokenFile(role);
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function isFresh(entry, email) {
  if (!entry?.idToken || !entry?.claims?.exp) return false;
  if (email && String(entry.email).toLowerCase() !== String(email).toLowerCase()) return false;
  return entry.claims.exp * 1000 - Date.now() > MIN_TOKEN_LIFETIME_MS;
}

function writeToken(role, email, idToken) {
  const claims = decodeJwt(idToken);
  if (!claims['custom:organization_id'] || !claims['custom:organization_type']) {
    throw new Error(
      `[api-auth] Token for role "${role}" has no organization claims — ` +
        'the account must finish organization selection after login.',
    );
  }
  fs.mkdirSync(AUTH_DIR, { recursive: true });
  const entry = { role, email, idToken, claims, savedAt: new Date().toISOString() };
  fs.writeFileSync(tokenFile(role), JSON.stringify(entry, null, 2));
  return entry;
}

/** Token for a role, or throws with a hint when global setup did not produce it. */
function requireToken(role = 'admin') {
  const entry = readToken(role);
  if (!entry) {
    throw new Error(`[api-auth] No token for role "${role}". Run the suite via playwright.api.config.js.`);
  }
  return entry;
}

module.exports = {
  configuredRoles,
  decodeJwt,
  isFresh,
  readToken,
  requireToken,
  writeToken,
};

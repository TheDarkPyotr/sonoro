// Single typed client for the Sonoro backend `/api` surface (contracts/openapi.yaml).
// The browser talks ONLY to this backend — never to Jellyfin directly. The session is
// an opaque httpOnly cookie, so every request must send credentials.

const BASE = '/api';

// Single source of truth for failure-mode copy (FR-009, SC-003). The backend already
// returns a safe `message`, but this guarantees clear copy for every code even if a
// message is missing, and covers client-only codes like `network_error`.
export const ERROR_COPY = {
  malformed_address: "That server address doesn't look valid.",
  missing_field: 'Please fill in all required fields.',
  server_unreachable: "Can't reach this server. Check the address and try again.",
  not_jellyfin: "This address isn't a compatible Jellyfin server.",
  incompatible_version: 'This Jellyfin server is too old. Please update it to 10.8 or newer.',
  invalid_credentials: 'Incorrect username or password.',
  no_session: 'Your session has ended. Please sign in again.',
  not_found: "We couldn't find that here.",
  network_error: "Can't reach Sonoro. Check your connection and try again.",
  upstream_error: 'Something went wrong talking to the server. Please try again.',
};

/** Map an error code to user-facing copy, preferring a server-supplied message. */
export function messageForCode(code, fallback) {
  return ERROR_COPY[code] || fallback || ERROR_COPY.upstream_error;
}

/** A normalized backend error: `code` is the stable machine code, `message` is safe to show. */
export class ApiError extends Error {
  constructor(code, message, status) {
    super(message || code);
    this.name = 'ApiError';
    this.code = code;
    this.message = message || code;
    this.status = status;
  }
}

// Pluggable handler for an *unexpected* 401 on an authenticated request — i.e. a session
// lost mid-use (FR-006). Wired by AuthProvider. The auth endpoints below opt out, since
// AuthProvider handles their 401s explicitly (login failure, no-session-on-load).
let onUnauthorized = null;
export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn;
}

async function request(path, { method = 'GET', body, signal, onAuthError = true } = {}) {
  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      credentials: 'include',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch {
    // Transport failure (offline, DNS, refused). Surface promptly — never hang (SC-003).
    throw new ApiError('network_error', ERROR_COPY.network_error, 0);
  }

  if (res.status === 204) return null;

  let data = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const code = data?.code || 'upstream_error';
    const message = messageForCode(code, data?.message);
    if (res.status === 401 && onAuthError && onUnauthorized) onUnauthorized(code);
    throw new ApiError(code, message, res.status);
  }
  return data;
}

/** Authenticated data calls (future feature endpoints) — trigger the global 401 handler. */
export function apiFetch(path, opts = {}) {
  return request(path, { ...opts, onAuthError: true });
}

export const api = {
  /** POST /server/verify → VerifiedServer. */
  verifyServer: (address) =>
    request('/server/verify', { method: 'POST', body: { address }, onAuthError: false }),

  /** POST /auth/login → Session ({ user, server }); sets the session cookie. */
  login: ({ address, username, password }) =>
    request('/auth/login', {
      method: 'POST',
      body: { address, username, password },
      onAuthError: false,
    }),

  /** GET /auth/session → Session, or throws ApiError('no_session') with 401. */
  getSession: () => request('/auth/session', { onAuthError: false }),

  /** DELETE /auth/session → null (cookie cleared, token revoked). */
  logout: () => request('/auth/session', { method: 'DELETE', onAuthError: false }),
};

# Sonoro Backend

The Rust backend is Sonoro's **sole Jellyfin API client** and session authority
(Constitution Principle VI). The React frontend (`../sonoro-app`) talks only to this
`/api` surface; the browser never calls Jellyfin directly and never receives the Jellyfin
access token — it holds only an opaque, httpOnly session cookie (`sonoro_session`).

Stack: `axum` + `tokio` + `reqwest` (rustls) + `sqlx`/SQLite via `tower-sessions`.

## Run

```bash
cd backend

# Configuration (all optional; defaults shown):
export SONORO_BIND=127.0.0.1:8787      # listen address
export SONORO_DB=./sonoro.db           # SQLite session store (created on first run)
export SONORO_COOKIE_SECURE=false      # set true when served over HTTPS
# export SONORO_TOKEN_KEY=<base64 of 32 bytes>   # optional: encrypt Jellyfin token at rest
# export SONORO_DEV_ORIGIN=http://localhost:5173 # optional cross-origin dev (CORS + credentials)
export RUST_LOG=sonoro=info,warn

cargo run
```

In dev, Vite proxies `/api` → `127.0.0.1:8787` so the cookie is first-party on
`localhost`. In production the frontend (`/app/`) and backend (`/api/`) sit behind one
Caddy origin.

Generate a token-encryption key:

```bash
head -c 32 /dev/urandom | base64
```

## `/api` overview

Full contract: [`../specs/001-server-connection-auth/contracts/openapi.yaml`](../specs/001-server-connection-auth/contracts/openapi.yaml).

| Method & path           | Purpose                                                        | Success | Errors |
|-------------------------|---------------------------------------------------------------|---------|--------|
| `POST /api/server/verify` | Confirm an address is a reachable, compatible Jellyfin server | `200` `VerifiedServer` | `400 malformed_address`, `422 not_jellyfin`/`incompatible_version`, `502 server_unreachable` |
| `POST /api/auth/login`    | Authenticate; establish a session, set the cookie             | `200` `Session` | `400 missing_field`, `401 invalid_credentials`, `502` |
| `GET /api/auth/session`   | Resume a session on app load (validates the token)            | `200` `Session` | `401 no_session` |
| `DELETE /api/auth/session`| Sign out: revoke the token, delete the record, clear the cookie | `204` | `401 no_session` |
| `GET /api/health`         | Liveness probe                                                 | `200 ok` | — |

Errors are `{ "code", "message" }`: `code` is a stable machine code the frontend maps to
copy; `message` is safe to display and never leaks secrets.

## Address normalization

`verify` (and `login` when given a raw address) normalizes input: trims; if no scheme,
tries `https://` then falls back to `http://`; accepts an explicit scheme as-is; strips
trailing slashes; preserves an explicit port. Syntactically invalid input is rejected
before any network call.

## Test

```bash
cargo test                       # unit + wiremock-backed contract/integration tests
cargo clippy --all-targets       # lint (CI runs with -D warnings)
cargo fmt
```

Contract tests stand up a `wiremock` fake Jellyfin (`/System/Info/Public`,
`/Users/AuthenticateByName`, `/Users/Me`, `/Sessions/Logout`) and drive the real `/api`
router over a temp SQLite store.

## Layout

```text
src/
  main.rs            # binary entrypoint: config, store, token encryption, listener
  lib.rs             # build_app() + session_layer() (shared with tests)
  config.rs          # env-driven configuration
  error.rs           # AppError → typed { code, message } responses
  session.rs         # session data model + at-rest token encryption
  routes/            # /api handlers (server.rs, auth.rs)
  jellyfin/          # the typed Jellyfin client (the only place that calls Jellyfin)
migrations/          # session store schema (applied by tower-sessions at startup)
tests/               # wiremock contract + persistence tests
```

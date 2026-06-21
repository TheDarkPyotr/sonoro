-- Session store schema (data-model.md "User Session").
--
-- This is the canonical shape of the server-side session table. The opaque cookie
-- value maps to `id`; `data` is the serialized SessionData blob holding the Jellyfin
-- token + user identity + verified server connection (NEVER exposed to the browser).
--
-- NOTE: the table is created/managed at startup by `tower-sessions-sqlx-store`'s
-- `SqliteStore::migrate()` (see backend/src/main.rs). This file documents that schema
-- and is the place to add any auxiliary tables this feature introduces later.
create table if not exists tower_sessions (
    id          text    primary key not null,
    data        blob    not null,
    expiry_date integer not null
);

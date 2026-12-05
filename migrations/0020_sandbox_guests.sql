-- One row per browser on this unlisted sandbox. The token itself is not stored.
-- These ids are not accounts and are not used to read anyone else's rows.

create table if not exists sandbox_guests (
  token_hash text primary key,
  user_id text not null unique,
  created_at timestamptz not null default now()
);

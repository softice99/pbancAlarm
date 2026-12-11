create table if not exists app_state (
  id integer primary key,
  filters jsonb,
  saved_at timestamptz,
  mail_addresses jsonb not null default '[]'::jsonb,
  mail_saved_at timestamptz,
  seen_keys jsonb not null default '[]'::jsonb,
  last_batch_slot bigint,
  last_batch_at timestamptz,
  last_batch_message text not null default ''
);

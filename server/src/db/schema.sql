create table if not exists email_accounts (
  id serial primary key,
  from_name text not null,
  email text not null,
  smtp_host text not null,
  smtp_port int not null,
  smtp_user text not null,
  smtp_pass_enc text not null,
  imap_host text not null,
  imap_port int not null,
  imap_user text not null,
  imap_pass_enc text not null,
  created_at timestamptz not null default now()
);

create table if not exists emails (
  id uuid primary key default gen_random_uuid(),
  account_id int not null references email_accounts(id) on delete cascade,
  to_addr text not null,
  subject text not null,
  body text not null,
  is_html boolean not null default false,
  status text not null default 'queued' check (status in ('queued','sent','failed','bounced')),
  error text,
  message_id text,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists emails_message_id_idx on emails(message_id);
create index if not exists emails_created_idx on emails(created_at desc);

create table if not exists links (
  id uuid primary key,
  email_id uuid not null references emails(id) on delete cascade,
  original_url text not null
);

create table if not exists events (
  id bigserial primary key,
  email_id uuid not null references emails(id) on delete cascade,
  type text not null check (type in ('open','click','reply','bounce')),
  link_id uuid references links(id) on delete set null,
  ip text,
  user_agent text,
  data text,
  created_at timestamptz not null default now()
);
create index if not exists events_email_idx on events(email_id, type);

create table if not exists processed_messages (
  account_id int not null references email_accounts(id) on delete cascade,
  message_id text not null,
  primary key (account_id, message_id)
);

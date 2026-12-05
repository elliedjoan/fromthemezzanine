create schema if not exists dashboard_private;
revoke all on schema dashboard_private from public;
create table if not exists dashboard_private.sections (
  name text primary key,
  revision integer not null default 0,
  body jsonb not null
);
insert into dashboard_private.sections(name,body) values
 ('calendar','{"tasks":[],"events":[]}'), ('todos','[]'), ('signals','[]'), ('maps','[]'), ('projects','[]'),
 ('wishlist','{"items":[],"alerts":[],"email":"","emailEnabled":false,"cronAt":null,"actionAt":null,"emailAt":null}')
on conflict do nothing;
create table if not exists dashboard_private.access (
  singleton boolean primary key default true check(singleton),
  password_hash text not null,
  attempts integer not null default 0,
  since timestamptz not null default now()
);
create table if not exists dashboard_private.sessions (
  token_hash text primary key, expires timestamptz not null
);
create table if not exists dashboard_private.integration (
  singleton boolean primary key default true check(singleton), token_hash text not null
);

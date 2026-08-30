create table if not exists share_owners (
  id text primary key,
  token_hash text not null unique,
  token_hint text not null,
  created_at integer not null,
  last_used_at integer,
  revoked_at integer
);

create table if not exists shares (
  id text primary key,
  owner_id text not null references share_owners(id),
  public_id text not null unique,
  public_secret_hash text not null,
  title text not null,
  description text,
  source_kind text not null,
  source_ids_json text not null,
  status text not null,
  latest_version integer not null,
  item_count integer not null,
  folder_count integer not null,
  content_hash text not null,
  total_views integer not null default 0,
  unique_viewers integer not null default 0,
  created_at integer not null,
  updated_at integer not null,
  revoked_at integer,
  last_viewed_at integer
);

create index if not exists shares_owner_id_idx on shares(owner_id, updated_at);
create index if not exists shares_public_id_idx on shares(public_id);

create table if not exists share_versions (
  id text primary key,
  share_id text not null references shares(id),
  version integer not null,
  snapshot_r2_key text not null,
  snapshot_hash text not null,
  schema_version integer not null,
  created_at integer not null,
  unique(share_id, version)
);

create table if not exists share_items (
  share_id text not null references shares(id),
  version integer not null,
  local_item_id text not null,
  local_folder_id text,
  title text not null,
  url text not null,
  url_hash text not null,
  domain text,
  source text not null,
  sort_order integer not null,
  primary key (share_id, version, local_item_id)
);

create index if not exists share_items_share_idx on share_items(share_id, version, sort_order);
create index if not exists share_items_url_hash_idx on share_items(url_hash);

create table if not exists share_unique_viewers (
  share_id text not null references shares(id),
  viewer_hash text not null,
  first_seen_at integer not null,
  last_seen_at integer not null,
  view_count integer not null default 1,
  primary key (share_id, viewer_hash)
);

create table if not exists share_view_daily (
  share_id text not null references shares(id),
  day text not null,
  total_views integer not null default 0,
  unique_viewers integer not null default 0,
  primary key (share_id, day)
);

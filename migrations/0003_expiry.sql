-- Optional share expiry (epoch ms). Null = never expires.
alter table shares add column expires_at integer;

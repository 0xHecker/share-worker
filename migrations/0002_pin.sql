-- Optional viewer PIN for protected shares. Null = no PIN (public).
alter table shares add column pin_hash text;
alter table shares add column pin_salt text;

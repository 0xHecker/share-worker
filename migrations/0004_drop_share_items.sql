-- Items now live only in the R2 snapshot, which is the source of truth for a
-- share's contents. The per-item D1 mirror (share_items) was only read by the
-- owner dashboard and was the cause of "too many SQL variables" on large
-- shares, because each item added 10 bound parameters to a single INSERT.
-- The owner dashboard now derives its item list from the snapshot instead.
DROP TABLE IF EXISTS share_items;

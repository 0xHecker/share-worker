CREATE TABLE share_reports (
  id TEXT PRIMARY KEY,
  share_id TEXT NOT NULL REFERENCES shares(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  reporter TEXT NOT NULL,
  target TEXT NOT NULL CHECK (target IN ('content', 'publisher')),
  reason TEXT NOT NULL CHECK (reason IN ('sexual-content', 'violence', 'harassment', 'privacy', 'other')),
  created_at INTEGER NOT NULL,
  resolved_at INTEGER,
  resolution TEXT,
  moderator TEXT,
  UNIQUE (share_id, version, reporter, target)
);

CREATE INDEX share_reports_open_idx ON share_reports (created_at, id) WHERE resolved_at IS NULL;
CREATE INDEX share_reports_reporter_idx ON share_reports (reporter, created_at);

CREATE TABLE share_publisher_blocks (
  viewer TEXT NOT NULL,
  owner_id TEXT NOT NULL REFERENCES share_owners(id) ON DELETE CASCADE,
  PRIMARY KEY (viewer, owner_id)
);

CREATE INDEX share_publisher_blocks_owner_idx ON share_publisher_blocks (owner_id);

CREATE TABLE share_publisher_suspensions (
  owner_id TEXT PRIMARY KEY REFERENCES share_owners(id) ON DELETE CASCADE,
  suspended_at INTEGER NOT NULL,
  moderator TEXT NOT NULL
);

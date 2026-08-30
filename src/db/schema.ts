import { integer, sqliteTable, text, uniqueIndex, primaryKey, index } from 'drizzle-orm/sqlite-core';

export const shareOwners = sqliteTable(
	'share_owners',
	{
		id: text('id').primaryKey(),
		tokenHash: text('token_hash').notNull().unique(),
		tokenHint: text('token_hint').notNull(),
		createdAt: integer('created_at').notNull(),
		lastUsedAt: integer('last_used_at'),
		revokedAt: integer('revoked_at'),
	},
	(table) => [uniqueIndex('share_owners_token_hash_idx').on(table.tokenHash)]
);

export const shares = sqliteTable(
	'shares',
	{
		id: text('id').primaryKey(),
		ownerId: text('owner_id').notNull().references(() => shareOwners.id),
		publicId: text('public_id').notNull().unique(),
		publicSecretHash: text('public_secret_hash').notNull(),
		title: text('title').notNull(),
		description: text('description'),
		sourceKind: text('source_kind').notNull(),
		sourceIdsJson: text('source_ids_json').notNull(),
		status: text('status').notNull(),
		latestVersion: integer('latest_version').notNull(),
		itemCount: integer('item_count').notNull(),
		folderCount: integer('folder_count').notNull(),
		contentHash: text('content_hash').notNull(),
		totalViews: integer('total_views').notNull().default(0),
		uniqueViewers: integer('unique_viewers').notNull().default(0),
		createdAt: integer('created_at').notNull(),
		updatedAt: integer('updated_at').notNull(),
		revokedAt: integer('revoked_at'),
		lastViewedAt: integer('last_viewed_at'),
		pinHash: text('pin_hash'),
		pinSalt: text('pin_salt'),
		expiresAt: integer('expires_at'),
	},
	(table) => [
		index('shares_owner_id_idx').on(table.ownerId, table.updatedAt),
		uniqueIndex('shares_public_id_idx').on(table.publicId),
	]
);

export const shareVersions = sqliteTable(
	'share_versions',
	{
		id: text('id').primaryKey(),
		shareId: text('share_id').notNull().references(() => shares.id),
		version: integer('version').notNull(),
		snapshotR2Key: text('snapshot_r2_key').notNull(),
		snapshotHash: text('snapshot_hash').notNull(),
		schemaVersion: integer('schema_version').notNull(),
		createdAt: integer('created_at').notNull(),
	},
	(table) => [uniqueIndex('share_versions_share_version_idx').on(table.shareId, table.version)]
);

export const shareUniqueViewers = sqliteTable(
	'share_unique_viewers',
	{
		shareId: text('share_id').notNull().references(() => shares.id),
		viewerHash: text('viewer_hash').notNull(),
		firstSeenAt: integer('first_seen_at').notNull(),
		lastSeenAt: integer('last_seen_at').notNull(),
		viewCount: integer('view_count').notNull().default(1),
	},
	(table) => [primaryKey({ columns: [table.shareId, table.viewerHash] })]
);

export const shareViewDaily = sqliteTable(
	'share_view_daily',
	{
		shareId: text('share_id').notNull().references(() => shares.id),
		day: text('day').notNull(),
		totalViews: integer('total_views').notNull().default(0),
		uniqueViewers: integer('unique_viewers').notNull().default(0),
	},
	(table) => [primaryKey({ columns: [table.shareId, table.day] })]
);

export type ShareOwnerRow = typeof shareOwners.$inferSelect;
export type ShareRow = typeof shares.$inferSelect;
export type ShareVersionRow = typeof shareVersions.$inferSelect;

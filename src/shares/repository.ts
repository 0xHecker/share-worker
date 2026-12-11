import { and, desc, eq, sql } from 'drizzle-orm';
import { getDb } from '../db/client';
import {
	shares,
	shareVersions,
	type ShareRow,
	type ShareVersionRow,
} from '../db/schema';
import { HttpError } from '../http/errors';
import { derivePinHash, randomToken, requireSecret, sha256Hex } from '../crypto/tokens';
import type { ShareSnapshotV1, ValidatedSnapshot } from '../snapshots/types';
import { writeSnapshot } from '../snapshots/storage';

export type CreateShareInput = {
	ownerId: string;
	title: string;
	description?: string;
	sourceKind: ShareSnapshotV1['source']['kind'];
	sourceIds: string[];
	validated: ValidatedSnapshot;
	publicBaseUrl: string;
	pin?: string | null;
	expiresAt?: number | null;
	/**
	 * The link's id and secret, when the owner makes them itself (Vibesearch
	 * derives the secret from its own key, so every device of an account can
	 * show the link again). Only the secret's hash is stored either way.
	 */
	link?: { publicId: string; publicSecret: string };
};

export type ShareWithVersion = {
	share: ShareRow;
	version: ShareVersionRow;
};

export async function createShare(env: Env, input: CreateShareInput) {
	const db = getDb(env);
	const now = Date.now();
	const shareId = `shr_${crypto.randomUUID()}`;
	const publicId = input.link?.publicId ?? randomToken('pub', 12);
	const publicSecret = input.link?.publicSecret ?? randomToken('sec', 24);
	const publicSecretHash = await sha256Hex(publicSecret);
	let pinHash: string | null = null;
	let pinSalt: string | null = null;
	if (input.pin) {
		pinSalt = randomToken('pin', 12);
		pinHash = await derivePinHash(input.pin, pinSalt, requireSecret(env, 'SHARE_TOKEN_PEPPER'));
	}
	const snapshotHash = await sha256Hex(input.validated.snapshotJson);
	const snapshotR2Key = snapshotKey(input.ownerId, shareId, 1);
	const shareRow: ShareRow = {
		id: shareId,
		ownerId: input.ownerId,
		publicId,
		publicSecretHash,
		title: input.title.trim(),
		description: input.description?.trim() || null,
		sourceKind: input.sourceKind,
		sourceIdsJson: JSON.stringify(input.sourceIds),
		status: 'active',
		latestVersion: 1,
		itemCount: input.validated.itemCount,
		folderCount: input.validated.folderCount,
		contentHash: snapshotHash,
		totalViews: 0,
		uniqueViewers: 0,
		createdAt: now,
		updatedAt: now,
		revokedAt: null,
		lastViewedAt: null,
		pinHash,
		pinSalt,
		expiresAt: input.expiresAt ?? null,
	};
	const versionRow: ShareVersionRow = {
		id: `ver_${crypto.randomUUID()}`,
		shareId,
		version: 1,
		snapshotR2Key,
		snapshotHash,
		schemaVersion: input.validated.snapshot.schemaVersion,
		createdAt: now,
	};
	await writeSnapshot(env, snapshotR2Key, input.validated.snapshotJson);
	await db.batch([
		db.insert(shares).values(shareRow),
		db.insert(shareVersions).values(versionRow),
	]);

	return {
		share: shareRow,
		version: versionRow,
		publicUrl: `${input.publicBaseUrl}/s/${publicId}.${publicSecret}`,
	};
}

export async function updateShareSnapshot(
	env: Env,
	ownerId: string,
	shareId: string,
	validated: ValidatedSnapshot
): Promise<ShareVersionRow> {
	const db = getDb(env);
	const share = await getOwnedShare(env, ownerId, shareId);
	if (share.status === 'revoked') throw new HttpError(409, 'SHARE_REVOKED', 'Share is revoked.');

	const now = Date.now();
	const nextVersion = share.latestVersion + 1;
	const snapshotJson = validated.snapshotJson;
	const snapshotHash = await sha256Hex(snapshotJson);
	const snapshotR2Key = snapshotKey(ownerId, shareId, nextVersion);
	const versionRow: ShareVersionRow = {
		id: `ver_${crypto.randomUUID()}`,
		shareId,
		version: nextVersion,
		snapshotR2Key,
		snapshotHash,
		schemaVersion: validated.snapshot.schemaVersion,
		createdAt: now,
	};
	await writeSnapshot(env, snapshotR2Key, snapshotJson);
	await db.batch([
		db.insert(shareVersions).values(versionRow),
		db
			.update(shares)
			.set({
				latestVersion: nextVersion,
				itemCount: validated.itemCount,
				folderCount: validated.folderCount,
				contentHash: snapshotHash,
				updatedAt: now,
			})
			.where(and(eq(shares.id, shareId), eq(shares.ownerId, ownerId))),
	]);
	return versionRow;
}

export async function listOwnedShares(env: Env, ownerId: string): Promise<ShareRow[]> {
	return getDb(env).query.shares.findMany({
		where: eq(shares.ownerId, ownerId),
		orderBy: desc(shares.updatedAt),
	});
}

export async function getOwnedShare(env: Env, ownerId: string, shareId: string): Promise<ShareRow> {
	const share = await getDb(env).query.shares.findFirst({
		where: and(eq(shares.id, shareId), eq(shares.ownerId, ownerId)),
	});
	if (!share) throw new HttpError(404, 'SHARE_NOT_FOUND', 'Share not found.');
	return share;
}

export async function getLatestVersion(env: Env, shareId: string, version: number): Promise<ShareVersionRow> {
	const row = await getDb(env).query.shareVersions.findFirst({
		where: and(eq(shareVersions.shareId, shareId), eq(shareVersions.version, version)),
	});
	if (!row) throw new HttpError(404, 'SHARE_NOT_FOUND', 'Share version not found.');
	return row;
}

export async function revokeShare(env: Env, ownerId: string, shareId: string): Promise<ShareRow> {
	const share = await getOwnedShare(env, ownerId, shareId);
	if (share.status === 'revoked') return share;
	const now = Date.now();
	await getDb(env)
		.update(shares)
		.set({ status: 'revoked', revokedAt: now, updatedAt: now })
		.where(and(eq(shares.id, shareId), eq(shares.ownerId, ownerId)));
	return { ...share, status: 'revoked', revokedAt: now, updatedAt: now };
}

export async function setShareExpiry(
	env: Env,
	ownerId: string,
	shareId: string,
	expiresAt: number | null
): Promise<ShareRow> {
	const share = await getOwnedShare(env, ownerId, shareId);
	const now = Date.now();
	await getDb(env)
		.update(shares)
		.set({ expiresAt, updatedAt: now })
		.where(and(eq(shares.id, shareId), eq(shares.ownerId, ownerId)));
	return { ...share, expiresAt, updatedAt: now };
}

export async function setSharePin(
	env: Env,
	ownerId: string,
	shareId: string,
	pin: string | null
): Promise<ShareRow> {
	const share = await getOwnedShare(env, ownerId, shareId);
	const now = Date.now();
	let pinHash: string | null = null;
	let pinSalt: string | null = null;
	if (pin) {
		pinSalt = randomToken('pin', 12);
		pinHash = await derivePinHash(pin, pinSalt, requireSecret(env, 'SHARE_TOKEN_PEPPER'));
	}
	await getDb(env)
		.update(shares)
		.set({ pinHash, pinSalt, updatedAt: now })
		.where(and(eq(shares.id, shareId), eq(shares.ownerId, ownerId)));
	return { ...share, pinHash, pinSalt, updatedAt: now };
}

export async function getPublicShare(env: Env, publicId: string): Promise<ShareRow> {
	const share = await getDb(env).query.shares.findFirst({
		where: eq(shares.publicId, publicId),
	});
	if (!share) throw new HttpError(404, 'SHARE_NOT_FOUND', 'Share not found.');
	return share;
}

export async function incrementShareViews(env: Env, shareId: string, isNewUnique: boolean): Promise<void> {
	await getDb(env)
		.update(shares)
		.set({
			totalViews: sql`${shares.totalViews} + 1`,
			uniqueViewers: isNewUnique ? sql`${shares.uniqueViewers} + 1` : sql`${shares.uniqueViewers}`,
			lastViewedAt: Date.now(),
		})
		.where(eq(shares.id, shareId));
}

/**
 * Erase an owner and everything it shared: snapshots, versions, view counts and
 * the owner row. Used when the account that owns the token is deleted.
 */
export async function eraseOwner(env: Env, ownerId: string): Promise<{ shares: number; objects: number }> {
	let objects = 0;
	let cursor: string | undefined;
	do {
		const page = await env.R2.list({ prefix: `shares/${ownerId}/`, cursor });
		if (page.objects.length) {
			await env.R2.delete(page.objects.map((object) => object.key));
			objects += page.objects.length;
		}
		cursor = page.truncated ? page.cursor : undefined;
	} while (cursor);
	const owned = 'select id from shares where owner_id = ?';
	const results = await env.DB.batch([
		env.DB.prepare(`delete from share_view_daily where share_id in (${owned})`).bind(ownerId),
		env.DB.prepare(`delete from share_unique_viewers where share_id in (${owned})`).bind(ownerId),
		env.DB.prepare(`delete from share_versions where share_id in (${owned})`).bind(ownerId),
		env.DB.prepare('delete from shares where owner_id = ?').bind(ownerId),
		env.DB.prepare('delete from share_owners where id = ?').bind(ownerId),
	]);
	return { shares: results[3]?.meta.changes ?? 0, objects };
}

function snapshotKey(ownerId: string, shareId: string, version: number): string {
	return `shares/${ownerId}/${shareId}/v${version}.json`;
}

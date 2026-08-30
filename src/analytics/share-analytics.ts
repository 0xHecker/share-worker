import { and, eq, sql } from 'drizzle-orm';
import { getDb } from '../db/client';
import { shareUniqueViewers, shareViewDaily } from '../db/schema';
import { hmacHex, requireSecret } from '../crypto/tokens';
import { incrementShareViews } from '../shares/repository';

export async function trackShareView(env: Env, request: Request, shareId: string): Promise<void> {
	const now = Date.now();
	const viewerHash = await getViewerHash(env, request);
	const day = new Date(now).toISOString().slice(0, 10);
	const db = getDb(env);

	let isNewUnique = false;
	try {
		await db.insert(shareUniqueViewers).values({
			shareId,
			viewerHash,
			firstSeenAt: now,
			lastSeenAt: now,
			viewCount: 1,
		});
		isNewUnique = true;
	} catch {
		await db
			.update(shareUniqueViewers)
			.set({
				lastSeenAt: now,
				viewCount: sql`${shareUniqueViewers.viewCount} + 1`,
			})
			.where(and(eq(shareUniqueViewers.shareId, shareId), eq(shareUniqueViewers.viewerHash, viewerHash)));
	}

	await incrementShareViews(env, shareId, isNewUnique);
	await upsertDaily(env, shareId, day, isNewUnique);
}

async function upsertDaily(env: Env, shareId: string, day: string, isNewUnique: boolean): Promise<void> {
	const db = getDb(env);
	try {
		await db.insert(shareViewDaily).values({
			shareId,
			day,
			totalViews: 1,
			uniqueViewers: isNewUnique ? 1 : 0,
		});
	} catch {
		await db
			.update(shareViewDaily)
			.set({
				totalViews: sql`${shareViewDaily.totalViews} + 1`,
				uniqueViewers: isNewUnique
					? sql`${shareViewDaily.uniqueViewers} + 1`
					: sql`${shareViewDaily.uniqueViewers}`,
			})
			.where(and(eq(shareViewDaily.shareId, shareId), eq(shareViewDaily.day, day)));
	}
}

async function getViewerHash(env: Env, request: Request): Promise<string> {
	const ip =
		request.headers.get('CF-Connecting-IP') ||
		request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
		'unknown';
	return hmacHex(normalizeIp(ip), requireSecret(env, 'SHARE_VIEWER_PEPPER'));
}

function normalizeIp(value: string): string {
	return value.trim().toLowerCase();
}

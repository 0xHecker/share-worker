import { eq } from 'drizzle-orm';
import { getDb } from '../db/client';
import { shareOwners, type ShareOwnerRow } from '../db/schema';
import { hmacHex, requireSecret, timingSafeEqual, tokenHint } from '../crypto/tokens';
import { HttpError } from '../http/errors';
import { generateOwnerId, OWNER_ID_COLLISION_RETRIES } from './owner-ids';

export type AuthenticatedOwner = {
	id: string;
	tokenHash: string;
};

export async function hashOwnerToken(env: Env, token: string): Promise<string> {
	return hmacHex(token, requireSecret(env, 'SHARE_TOKEN_PEPPER'));
}

export function readBearerToken(request: Request): string {
	const header = request.headers.get('Authorization') || '';
	const match = /^Bearer\s+(.+)$/i.exec(header.trim());
	if (!match) throw new HttpError(401, 'OWNER_TOKEN_REQUIRED', 'Owner token required.');
	return match[1].trim();
}

export async function requireOwner(request: Request, env: Env): Promise<AuthenticatedOwner> {
	const token = readBearerToken(request);
	const tokenHash = await hashOwnerToken(env, token);
	const db = getDb(env);
	const owner = await db.query.shareOwners.findFirst({
		where: eq(shareOwners.tokenHash, tokenHash),
	});
	if (!owner || !timingSafeEqual(owner.tokenHash, tokenHash)) {
		throw new HttpError(401, 'OWNER_TOKEN_INVALID', 'Owner token invalid.');
	}
	if (owner.revokedAt) throw new HttpError(401, 'OWNER_TOKEN_REVOKED', 'Owner token revoked.');
	await db.update(shareOwners).set({ lastUsedAt: Date.now() }).where(eq(shareOwners.id, owner.id));
	return { id: owner.id, tokenHash };
}

export async function createOwner(env: Env, clientGeneratedToken: string): Promise<ShareOwnerRow> {
	const token = clientGeneratedToken.trim();
	if (!/^vshr_owner_[A-Za-z0-9_-]{32,}$/.test(token)) {
		throw new HttpError(422, 'OWNER_TOKEN_INVALID', 'Owner token format invalid.');
	}

	const db = getDb(env);
	const tokenHash = await hashOwnerToken(env, token);
	const existing = await db.query.shareOwners.findFirst({
		where: eq(shareOwners.tokenHash, tokenHash),
	});
	if (existing) return existing;

	const now = Date.now();
	for (let attempt = 0; attempt < OWNER_ID_COLLISION_RETRIES; attempt++) {
		const owner: ShareOwnerRow = {
			id: generateOwnerId(),
			tokenHash,
			tokenHint: tokenHint(token),
			createdAt: now,
			lastUsedAt: now,
			revokedAt: null,
		};
		try {
			await db.insert(shareOwners).values(owner);
			return owner;
		} catch (error) {
			const tokenOwner = await db.query.shareOwners.findFirst({
				where: eq(shareOwners.tokenHash, tokenHash),
			});
			if (tokenOwner) return tokenOwner;
			if (!isUniqueConstraintError(error)) throw error;
		}
	}

	throw new HttpError(503, 'OWNER_ID_EXHAUSTED', 'Could not allocate owner id. Retry request.');
}

function isUniqueConstraintError(error: unknown): boolean {
	if (!(error instanceof Error)) return false;
	return /constraint|unique|primary/i.test(error.message);
}

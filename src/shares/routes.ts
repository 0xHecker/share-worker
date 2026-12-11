import { eq } from 'drizzle-orm';
import { createOwner, requireOwner } from '../auth/owner-token';
import { getDb } from '../db/client';
import { shareViewDaily } from '../db/schema';
import { derivePinHash, requireSecret, sha256Hex, timingSafeEqual } from '../crypto/tokens';
import { HttpError } from '../http/errors';
import { jsonResponse, readJsonBody, requireMethod } from '../http/response';
import { readSnapshot } from '../snapshots/storage';
import { SHARE_LIMITS, validateSnapshot } from '../snapshots/validate';
import { trackShareView } from '../analytics/share-analytics';
import {
	createShare,
	eraseOwner,
	getLatestVersion,
	getOwnedShare,
	getPublicShare,
	listOwnedShares,
	revokeShare,
	setShareExpiry,
	setSharePin,
	updateShareSnapshot,
} from './repository';
import { ownerShareSummary, publicBaseUrl, snapshotItemSummaries } from './serializers';
import { assertPublisherCanShare, checkPublisherAccess, moderatePublicShare } from './moderation';

const BODY_LIMIT_BYTES = 9_000_000;

type OwnerCreateBody = {
	clientGeneratedToken?: string;
};

type ShareWriteBody = {
	title?: string;
	description?: string;
	sourceKind?: 'folder' | 'folders' | 'items';
	sourceIds?: string[];
	snapshot?: unknown;
	pin?: string;
	expiresAt?: number | null;
	publicId?: string;
	publicSecret?: string;
};

/** An owner-made link: both parts or neither, each long enough to guess at no faster than ours. */
function normalizeOwnerLink(publicId: unknown, publicSecret: unknown): { publicId: string; publicSecret: string } | undefined {
	if (publicId === undefined && publicSecret === undefined) return undefined;
	if (
		typeof publicId !== 'string' || !/^pub_[A-Za-z0-9_-]{16,64}$/.test(publicId) ||
		typeof publicSecret !== 'string' || !/^sec_[A-Za-z0-9_-]{32,128}$/.test(publicSecret)
	) {
		throw new HttpError(400, 'REQUEST_INVALID', 'publicId and publicSecret must be given together, in the right form.');
	}
	return { publicId, publicSecret };
}

export async function routeShareRequest(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
	const url = new URL(request.url);
	if (request.method === 'OPTIONS') return jsonResponse(env, {}, { status: 204 });

	if (url.pathname === '/v1/share-owners') {
		requireMethod(request, 'POST');
		return handleCreateOwner(request, env);
	}

	if (url.pathname === '/v1/share-owners/me') {
		requireMethod(request, 'DELETE');
		return handleEraseOwner(request, env);
	}

	if (url.pathname === '/v1/shares') {
		if (request.method === 'POST') return handleCreateShare(request, env);
		if (request.method === 'GET') return handleListShares(request, env);
		throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'Use GET or POST.');
	}

	const ownedShareMatch = /^\/v1\/shares\/([^/]+)(?:\/([^/]+))?$/.exec(url.pathname);
	if (ownedShareMatch) {
		const [, shareId, action] = ownedShareMatch;
		if (!action && request.method === 'GET') return handleShareDetail(request, env, shareId);
		if (action === 'snapshot' && request.method === 'PUT') return handleUpdateShare(request, env, shareId);
		if (action === 'revoke' && request.method === 'POST') return handleRevokeShare(request, env, shareId);
		if (action === 'expiry' && request.method === 'POST') return handleSetExpiry(request, env, shareId);
		if (action === 'pin' && request.method === 'POST') return handleSetPin(request, env, shareId);
		throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'Unsupported share operation.');
	}

	const apiPublicExportMatch = /^\/v1\/public-shares\/([^/.]+)\.([^/]+)\/export\.json$/.exec(url.pathname);
	const shortPublicExportMatch = /^\/s\/([^/.]+)\.([^/.]+)\.json$/.exec(url.pathname);
	const publicExportMatch = apiPublicExportMatch || shortPublicExportMatch;
	if (publicExportMatch && request.method === 'GET') {
		return handlePublicView(request, env, ctx, publicExportMatch[1], publicExportMatch[2], { exportJson: true });
	}

	const apiPublicMatch = /^\/v1\/public-shares\/([^/.]+)\.([^/.]+)$/.exec(url.pathname);
	const publicAction = /^\/v1\/public-shares\/([^/.]+)\.([^/.]+)\/(report|block|unblock)$/.exec(url.pathname);
	if (publicAction && request.method === 'POST') {
		const [, publicId, secret, action] = publicAction;
		const share = await authorizePublicShare(request, env, publicId, secret);
		return moderatePublicShare(env, request, share, action);
	}
	const shortPublicMatch = /^\/s\/([^/.]+)\.([^/.]+)$/.exec(url.pathname);
	const publicMatch = apiPublicMatch || shortPublicMatch;
	if (publicMatch && request.method === 'GET') {
		return handlePublicView(request, env, ctx, publicMatch[1], publicMatch[2]);
	}

	throw new HttpError(404, 'NOT_FOUND', 'Route not found.');
}

async function handleCreateOwner(request: Request, env: Env): Promise<Response> {
	const body = await readObjectBody<OwnerCreateBody>(request, 20_000);
	if (!body.clientGeneratedToken) {
		throw new HttpError(422, 'OWNER_TOKEN_REQUIRED', 'Client-generated owner token required.');
	}
	const token = body.clientGeneratedToken;
	const owner = await createOwner(env, token);
	return jsonResponse(env, {
		ownerId: owner.id,
		tokenHint: owner.tokenHint,
		createdAt: owner.createdAt,
	});
}

async function handleEraseOwner(request: Request, env: Env): Promise<Response> {
	const owner = await requireOwner(request, env);
	const erased = await eraseOwner(env, owner.id);
	return jsonResponse(env, { erased: true, ...erased }, { headers: { 'Cache-Control': 'no-store' } });
}

async function handleCreateShare(request: Request, env: Env): Promise<Response> {
	const owner = await requireOwner(request, env);
	await assertPublisherCanShare(env, owner.id);
	const body = await readObjectBody<ShareWriteBody>(request, BODY_LIMIT_BYTES);
	const validated = validateSnapshot(body.snapshot);
	const sourceKind = normalizeSourceKind(body.sourceKind) || validated.snapshot.source.kind;
	const sourceIds = normalizeSourceIds(body.sourceIds) || validated.snapshot.source.ids;
	const title = normalizeTitle(body.title || validated.snapshot.title);
	const description = normalizeDescription(body.description ?? validated.snapshot.description);
	const pin = normalizePin(body.pin);
	const expiresAt = normalizeExpiresAt(body.expiresAt);
	const link = normalizeOwnerLink(body.publicId, body.publicSecret);

	const created = await createShare(env, {
		...(link ? { link } : {}),
		ownerId: owner.id,
		title,
		description,
		sourceKind,
		sourceIds,
		validated,
		publicBaseUrl: publicBaseUrl(env, request),
		pin,
		expiresAt,
	});

	return jsonResponse(env, {
		shareId: created.share.id,
		publicUrl: created.publicUrl,
		publicId: created.share.publicId,
		version: created.version.version,
		itemCount: created.share.itemCount,
		folderCount: created.share.folderCount,
		createdAt: created.share.createdAt,
		requiresPin: !!pin,
		expiresAt: created.share.expiresAt,
	});
}

async function readObjectBody<T extends Record<string, unknown>>(request: Request, maxBytes: number): Promise<T> {
	const body = await readJsonBody<unknown>(request, maxBytes);
	if (!body || typeof body !== 'object' || Array.isArray(body)) {
		throw new HttpError(400, 'REQUEST_INVALID', 'Request body must be a JSON object.');
	}
	return body as T;
}

function normalizeSourceKind(value: unknown): 'folder' | 'folders' | 'items' | null {
	return value === 'folder' || value === 'folders' || value === 'items' ? value : null;
}

function normalizeSourceIds(value: unknown): string[] | null {
	if (!Array.isArray(value)) return null;
	const ids = value
		.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
		.map((item) => item.trim());
	return ids.length > 0 ? ids : null;
}

function normalizeTitle(value: unknown): string {
	if (typeof value !== 'string' || value.trim().length === 0) {
		throw new HttpError(422, 'SNAPSHOT_INVALID', 'Share title required.');
	}
	const title = value.trim();
	if (title.length > SHARE_LIMITS.maxTitleChars) {
		throw new HttpError(422, 'SNAPSHOT_INVALID', 'Share title too long.');
	}
	return title;
}

function normalizeDescription(value: unknown): string | undefined {
	if (value === undefined || value === null) return undefined;
	if (typeof value !== 'string') {
		throw new HttpError(422, 'SNAPSHOT_INVALID', 'Share description invalid.');
	}
	const description = value.trim();
	if (!description) return undefined;
	if (description.length > SHARE_LIMITS.maxDescriptionChars) {
		throw new HttpError(422, 'SNAPSHOT_INVALID', 'Share description too long.');
	}
	return description;
}

function normalizePin(value: unknown): string | undefined {
	if (value === undefined || value === null) return undefined;
	if (typeof value !== 'string') {
		throw new HttpError(422, 'PIN_INVALID', 'PIN must be a string.');
	}
	const pin = value.trim();
	if (!pin) return undefined;
	if (!/^[A-Za-z0-9]{4,32}$/.test(pin)) {
		throw new HttpError(422, 'PIN_INVALID', 'PIN must be 4-32 letters or digits.');
	}
	return pin;
}

function normalizeExpiresAt(value: unknown): number | null {
	if (value === undefined || value === null) return null;
	if (typeof value !== 'number' || !Number.isFinite(value)) {
		throw new HttpError(422, 'EXPIRY_INVALID', 'expiresAt must be an epoch-ms number or null.');
	}
	const ts = Math.floor(value);
	if (ts <= Date.now()) {
		throw new HttpError(422, 'EXPIRY_INVALID', 'expiresAt must be in the future.');
	}
	return ts;
}

async function handleListShares(request: Request, env: Env): Promise<Response> {
	const owner = await requireOwner(request, env);
	const rows = await listOwnedShares(env, owner.id);
	return jsonResponse(env, { shares: rows.map((share) => ownerShareSummary(env, request, share)) });
}

async function handleShareDetail(request: Request, env: Env, shareId: string): Promise<Response> {
	const owner = await requireOwner(request, env);
	const share = await getOwnedShare(env, owner.id, shareId);
	const version = await getLatestVersion(env, share.id, share.latestVersion);
	const [snapshot, daily] = await Promise.all([
		readSnapshot(env, version.snapshotR2Key),
		getDb(env).query.shareViewDaily.findMany({
			where: eq(shareViewDaily.shareId, share.id),
			orderBy: shareViewDaily.day,
		}),
	]);
	return jsonResponse(env, {
		share: ownerShareSummary(env, request, share),
		snapshot,
		items: snapshotItemSummaries(snapshot),
		analytics: {
			totalViews: share.totalViews,
			uniqueViewers: share.uniqueViewers,
			daily,
		},
	});
}

async function handleUpdateShare(request: Request, env: Env, shareId: string): Promise<Response> {
	const owner = await requireOwner(request, env);
	await assertPublisherCanShare(env, owner.id);
	const body = await readJsonBody<ShareWriteBody>(request, BODY_LIMIT_BYTES);
	const validated = validateSnapshot(body.snapshot);
	const version = await updateShareSnapshot(env, owner.id, shareId, validated);
	return jsonResponse(env, {
		shareId,
		version: version.version,
		updatedAt: version.createdAt,
	});
}

async function handleRevokeShare(request: Request, env: Env, shareId: string): Promise<Response> {
	const owner = await requireOwner(request, env);
	const share = await revokeShare(env, owner.id, shareId);
	return jsonResponse(env, {
		shareId: share.id,
		status: share.status,
		revokedAt: share.revokedAt,
	});
}

async function handleSetExpiry(request: Request, env: Env, shareId: string): Promise<Response> {
	const owner = await requireOwner(request, env);
	const body = await readObjectBody<{ expiresAt?: number | null }>(request, 20_000);
	const expiresAt = normalizeExpiresAt(body.expiresAt);
	const share = await setShareExpiry(env, owner.id, shareId, expiresAt);
	return jsonResponse(env, {
		shareId: share.id,
		expiresAt: share.expiresAt,
		updatedAt: share.updatedAt,
	});
}

async function handleSetPin(request: Request, env: Env, shareId: string): Promise<Response> {
	const owner = await requireOwner(request, env);
	const body = await readObjectBody<{ pin?: string | null }>(request, 20_000);
	let pin: string | null = null;
	if (typeof body.pin === 'string' && body.pin.trim().length > 0) {
		pin = normalizePin(body.pin) ?? null;
	}
	const share = await setSharePin(env, owner.id, shareId, pin);
	return jsonResponse(env, {
		shareId: share.id,
		requiresPin: !!share.pinHash,
		updatedAt: share.updatedAt,
	});
}

async function authorizePublicShare(
	request: Request,
	env: Env,
	publicId: string,
	publicSecret: string
) {
	const share = await getPublicShare(env, publicId);
	const secretHash = await sha256Hex(publicSecret);
	if (!timingSafeEqual(share.publicSecretHash, secretHash)) {
		throw new HttpError(404, 'SHARE_NOT_FOUND', 'Share not found.');
	}
	if (share.status === 'revoked' || share.revokedAt) {
		throw new HttpError(410, 'SHARE_REVOKED', 'Share revoked.');
	}
	if (share.expiresAt && Date.now() > share.expiresAt) {
		throw new HttpError(410, 'SHARE_EXPIRED', 'This share has expired.');
	}

	if (share.pinHash && share.pinSalt) {
		const pin = (
			request.headers.get('x-share-pin') ||
			new URL(request.url).searchParams.get('pin') ||
			''
		).trim();
		if (!pin) {
			throw new HttpError(401, 'PIN_REQUIRED', 'This share is protected by a PIN.');
		}
		const candidate = await derivePinHash(pin, share.pinSalt, requireSecret(env, 'SHARE_TOKEN_PEPPER'));
		if (!timingSafeEqual(candidate, share.pinHash)) {
			throw new HttpError(403, 'PIN_INVALID', 'Incorrect PIN.');
		}
	}

	return share;
}

async function handlePublicView(
	request: Request,
	env: Env,
	ctx: ExecutionContext,
	publicId: string,
	publicSecret: string,
	options: { exportJson?: boolean } = {}
): Promise<Response> {
	const share = await authorizePublicShare(request, env, publicId, publicSecret);
	await checkPublisherAccess(env, request, share);
	const version = await getLatestVersion(env, share.id, share.latestVersion);
	const snapshot = await readSnapshot(env, version.snapshotR2Key);
	if (options.exportJson) {
		return jsonResponse(env, snapshot, {
			headers: {
				'Cache-Control': 'no-store',
				'Content-Disposition': `attachment; filename="${safeDownloadName(share.title)}.json"`,
				ETag: `"${share.id}-${share.latestVersion}-${share.contentHash}"`,
			},
		});
	}
	ctx.waitUntil(trackShareView(env, request, share.id).catch((error) => console.warn('Share analytics failed:', error)));
	return jsonResponse(
		env,
		{
			status: 'active',
			share: {
				title: share.title,
				description: share.description || '',
				version: share.latestVersion,
				itemCount: share.itemCount,
				folderCount: share.folderCount,
				createdAt: share.createdAt,
				updatedAt: share.updatedAt,
			},
			snapshot,
		},
		{
			headers: {
				'Cache-Control': 'no-store',
				ETag: `"${share.id}-${share.latestVersion}-${share.contentHash}"`,
			},
		}
	);
}

function safeDownloadName(title: string): string {
	const normalized = title
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 80);
	return normalized || 'vibesearch-share';
}

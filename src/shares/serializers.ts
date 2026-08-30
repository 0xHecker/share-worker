import type { ShareRow } from '../db/schema';

export function publicBaseUrl(env: Env, request: Request): string {
	const configured = env.PUBLIC_SHARE_BASE_URL?.trim();
	if (configured) return configured.replace(/\/+$/, '');
	const url = new URL(request.url);
	return url.origin;
}

export function sourceIds(share: ShareRow): string[] {
	try {
		const parsed = JSON.parse(share.sourceIdsJson);
		return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === 'string') : [];
	} catch {
		return [];
	}
}

export function ownerShareSummary(env: Env, request: Request, share: ShareRow) {
	return {
		shareId: share.id,
		publicUrl: `${publicBaseUrl(env, request)}/s/${share.publicId}.<secret-hidden>`,
		title: share.title,
		description: share.description || '',
		status: share.status,
		requiresPin: !!share.pinHash,
		sourceKind: share.sourceKind,
		sourceIds: sourceIds(share),
		itemCount: share.itemCount,
		folderCount: share.folderCount,
		totalViews: share.totalViews,
		uniqueViewers: share.uniqueViewers,
		createdAt: share.createdAt,
		updatedAt: share.updatedAt,
		revokedAt: share.revokedAt,
		lastViewedAt: share.lastViewedAt,
		expiresAt: share.expiresAt,
	};
}

function domainFromUrl(value: string): string | null {
	try {
		return new URL(value).hostname.toLowerCase().replace(/^www\./, '');
	} catch {
		return null;
	}
}

/**
 * Build the flat item summaries the owner dashboard expects directly from the
 * R2 snapshot. The snapshot is the source of truth — we no longer keep a
 * per-item copy in D1 (that bulk insert tripped D1's 100-bound-parameter limit
 * on large shares). Defensive about field types since the snapshot is untyped
 * JSON read back from R2.
 */
export function snapshotItemSummaries(snapshot: Record<string, unknown>) {
	const rawItems = (snapshot as { items?: unknown }).items;
	const items = Array.isArray(rawItems) ? rawItems : [];
	return items.map((raw, index) => {
		const item = (raw ?? {}) as {
			id?: unknown;
			folderId?: unknown;
			title?: unknown;
			url?: unknown;
			source?: unknown;
		};
		const url = typeof item.url === 'string' ? item.url : '';
		return {
			itemId: typeof item.id === 'string' ? item.id : '',
			folderId: typeof item.folderId === 'string' ? item.folderId : null,
			title: typeof item.title === 'string' ? item.title : '',
			url,
			domain: url ? domainFromUrl(url) : null,
			source: typeof item.source === 'string' ? item.source : '',
			sortOrder: index,
		};
	});
}

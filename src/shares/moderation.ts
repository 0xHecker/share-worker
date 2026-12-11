import { WorkerEntrypoint } from 'cloudflare:workers';
import { hmacHex, requireSecret } from '../crypto/tokens';
import type { ShareRow } from '../db/schema';
import { HttpError } from '../http/errors';
import { errorResponse, jsonResponse, readJsonBody } from '../http/response';
import { readSnapshot } from '../snapshots/storage';
import { getLatestVersion } from './repository';

const noStore = { 'Cache-Control': 'no-store' };
const reasons = new Set(['sexual-content', 'violence', 'harassment', 'privacy', 'other']);

async function viewerHash(env: Env, request: Request, required = false) {
	const viewer = request.headers.get('x-vs-share-viewer');
	if (viewer && /^[0-9a-f-]{36}$/i.test(viewer)) {
		return hmacHex(`share-moderation:v1:${viewer.toLowerCase()}`, requireSecret(env, 'SHARE_VIEWER_PEPPER'));
	}
	if (required) throw new HttpError(400, 'INVALID_VIEWER', 'Reload the link and try again.');
	return null;
}

export async function assertPublisherCanShare(env: Env, ownerId: string) {
	const suspension = await env.DB.prepare('SELECT 1 FROM share_publisher_suspensions WHERE owner_id = ?').bind(ownerId).first();
	if (suspension) throw new HttpError(403, 'PUBLISHER_SUSPENDED', 'Sharing is suspended for this publisher.');
}

export async function checkPublisherAccess(env: Env, request: Request, share: ShareRow) {
	const hash = await viewerHash(env, request);
	const result = await env.DB.prepare(`
		SELECT EXISTS(SELECT 1 FROM share_publisher_suspensions WHERE owner_id = ?1) AS suspended,
		       EXISTS(SELECT 1 FROM share_publisher_blocks WHERE owner_id = ?1 AND viewer = ?2) AS blocked
	`).bind(share.ownerId, hash).first<{ suspended: number; blocked: number }>();
	if (result?.suspended) throw new HttpError(410, 'SHARE_REVOKED', 'This share was turned off.');
	if (result?.blocked) throw new HttpError(403, 'PUBLISHER_BLOCKED', 'You blocked this publisher.');
}

export async function moderatePublicShare(env: Env, request: Request, share: ShareRow, action: string) {
	const hash = await viewerHash(env, request, true);
	if (action === 'block') {
		await env.DB.prepare('INSERT OR IGNORE INTO share_publisher_blocks (viewer, owner_id) VALUES (?, ?)')
			.bind(hash, share.ownerId).run();
	} else if (action === 'unblock') {
		await env.DB.prepare('DELETE FROM share_publisher_blocks WHERE viewer = ? AND owner_id = ?')
			.bind(hash, share.ownerId).run();
	} else {
		const body = await readJsonBody<{ target?: unknown; reason?: unknown; version?: unknown } | null>(request, 1024);
		if ((body?.target !== 'publisher' && body?.target !== 'content') || typeof body.reason !== 'string' || !reasons.has(body.reason)) {
			throw new HttpError(400, 'INVALID_REPORT', 'Choose what you want to report and why.');
		}
		if (typeof body.version !== 'number' || !Number.isSafeInteger(body.version) || body.version < 1 || body.version > share.latestVersion) {
			throw new HttpError(409, 'SHARE_CHANGED', 'Reload the link and try again.');
		}
		const now = Date.now();
		const result = await env.DB.prepare(`
			INSERT OR IGNORE INTO share_reports (id, share_id, version, reporter, target, reason, created_at)
			SELECT ?2, ?3, ?4, ?1, ?5, ?6, ?7
			WHERE (SELECT count(*) FROM share_reports WHERE reporter = ?1 AND created_at >= ?8) < 20
		`)
			.bind(hash, crypto.randomUUID(), share.id, body.version, body.target, body.reason, now, now - 86_400_000).run();
		if (!result.meta.changes) {
			const duplicate = await env.DB.prepare(
				'SELECT 1 FROM share_reports WHERE share_id = ? AND version = ? AND reporter = ? AND target = ?'
			).bind(share.id, body.version, hash, body.target).first();
			if (!duplicate) throw new HttpError(429, 'REPORT_LIMIT', 'You have sent too many reports. Try again tomorrow.');
		}
	}
	return jsonResponse(env, { ok: true }, { headers: noStore });
}

type Report = { id: string; shareId: string; ownerId: string; version: number; reason: string; target: string; createdAt: number; title: string };
const selectReport = `
	SELECT r.id, r.share_id AS shareId, s.owner_id AS ownerId, r.version, r.reason, r.target, r.created_at AS createdAt, s.title
	FROM share_reports r JOIN shares s ON s.id = r.share_id
`;

export class ShareModerationAdmin extends WorkerEntrypoint<Env> {
	async fetch(request: Request): Promise<Response> {
		const { env } = this;
		try {
			const path = new URL(request.url).pathname;
			if (path === '/reports' && request.method === 'GET') {
				const reports = await env.DB.prepare(`${selectReport} WHERE r.resolved_at IS NULL ORDER BY r.created_at, r.id LIMIT 50`).all<Report>();
				return jsonResponse(env, { reports: reports.results }, { headers: noStore });
			}
			const id = /^\/reports\/([0-9a-f-]{36})$/.exec(path)?.[1];
			const report = id ? await env.DB.prepare(`${selectReport} WHERE r.id = ? AND r.resolved_at IS NULL`).bind(id).first<Report>() : null;
			if (!report) throw new HttpError(404, 'REPORT_NOT_FOUND', 'This report is no longer open.');
			if (request.method === 'GET') {
				const version = await getLatestVersion(env, report.shareId, report.version);
				const snapshot = await readSnapshot(env, version.snapshotR2Key);
				return jsonResponse(env, { report, snapshot }, { headers: noStore });
			}
			if (request.method !== 'POST') throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'Use GET or POST.');
			const body = await readJsonBody<{ action?: string; moderator?: string } | null>(request, 1024);
			const action = body?.action;
			const actor = body?.moderator;
			if (!actor || typeof actor !== 'string' || actor.length > 128 || (action !== 'dismiss' && action !== 'remove' && action !== 'suspend')) {
				throw new HttpError(400, 'INVALID_RESOLUTION', 'Choose a moderation action.');
			}
			const now = Date.now();
			const claim = 'EXISTS (SELECT 1 FROM share_reports WHERE id = ? AND resolved_at IS NULL)';
			const resolve = env.DB.prepare('UPDATE share_reports SET resolved_at = ?, resolution = ?, moderator = ? WHERE id = ? AND resolved_at IS NULL')
				.bind(now, action, actor, report.id);
			const statements = [];
			if (action === 'suspend') {
				statements.push(env.DB.prepare(`
					INSERT OR IGNORE INTO share_publisher_suspensions (owner_id, suspended_at, moderator) SELECT ?, ?, ? WHERE ${claim}
				`).bind(report.ownerId, now, actor, report.id));
			}
			if (action === 'remove') {
				statements.push(env.DB.prepare(`
					UPDATE shares SET status = 'revoked', revoked_at = ?, updated_at = ? WHERE id = ? AND revoked_at IS NULL AND ${claim}
				`).bind(now, now, report.shareId, report.id));
			}
			const result = await env.DB.batch([...statements, resolve]);
			if (!result[result.length - 1]?.meta.changes) throw new HttpError(409, 'REPORT_RESOLVED', 'Another moderator already resolved this report.');
			return jsonResponse(env, { ok: true }, { headers: noStore });
		} catch (error) {
			return errorResponse(env, error);
		}
	}
}

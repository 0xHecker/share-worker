import { env, createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { beforeAll, describe, expect, it } from 'vitest';
import worker, { ShareModerationAdmin } from '../src/index';
import moderationSql from '../migrations/0005_share_moderation.sql?raw';
import { isOwnerIdFormat, OWNER_ID_MIN_POSSIBILITIES, OWNER_ID_POSSIBILITIES } from '../src/auth/owner-ids';

const IncomingRequest = Request<unknown, IncomingRequestCfProperties>;
const testEnv = {
	...env,
	SHARE_TOKEN_PEPPER: 'test-owner-pepper-at-least-16',
	SHARE_VIEWER_PEPPER: 'test-viewer-pepper-at-least-16',
	PUBLIC_SHARE_BASE_URL: 'https://share.test',
} as unknown as Env;

const TEST_SCHEMA = [
	'create table if not exists share_owners (id text primary key, token_hash text not null unique, token_hint text not null, created_at integer not null, last_used_at integer, revoked_at integer)',
	'create table if not exists shares (id text primary key, owner_id text not null references share_owners(id), public_id text not null unique, public_secret_hash text not null, title text not null, description text, source_kind text not null, source_ids_json text not null, status text not null, latest_version integer not null, item_count integer not null, folder_count integer not null, content_hash text not null, total_views integer not null default 0, unique_viewers integer not null default 0, created_at integer not null, updated_at integer not null, revoked_at integer, last_viewed_at integer, pin_hash text, pin_salt text, expires_at integer)',
	'create table if not exists share_versions (id text primary key, share_id text not null references shares(id), version integer not null, snapshot_r2_key text not null, snapshot_hash text not null, schema_version integer not null, created_at integer not null, unique(share_id, version))',
	'create table if not exists share_unique_viewers (share_id text not null references shares(id), viewer_hash text not null, first_seen_at integer not null, last_seen_at integer not null, view_count integer not null default 1, primary key (share_id, viewer_hash))',
	'create table if not exists share_view_daily (share_id text not null references shares(id), day text not null, total_views integer not null default 0, unique_viewers integer not null default 0, primary key (share_id, day))',
];

beforeAll(async () => {
	for (const statement of TEST_SCHEMA) {
		await testEnv.DB.exec(statement);
	}
	await testEnv.DB.batch(moderationSql.split(';').map((statement) => statement.trim()).filter(Boolean).map((statement) => testEnv.DB.prepare(statement)));
});

function ownerToken(suffix: string) {
	return `vshr_owner_${suffix.padEnd(40, 'A')}`;
}

function sampleSnapshot(overrides: Record<string, unknown> = {}) {
	return {
		schemaVersion: 1,
		title: 'Shared research',
		createdAt: 1782000000000,
		source: { kind: 'folder', ids: ['folder-1'] },
		spaces: [{ id: 'space-1', name: 'Public', slug: 'public', sortOrder: 0 }],
		folders: [{ id: 'folder-1', name: 'Cats', spaceId: 'space-1', type: 'tab_group', sortOrder: 0 }],
		items: [
			{
				id: 'item-1',
				title: 'Cat video',
				textContent: 'nice',
				url: 'https://example.com/cat',
				source: 'web',
				folderId: 'folder-1',
				spaceId: 'space-1',
				media: [
					{
						type: 'image',
						storageType: 's3',
						originalUrl: 'https://example.com/cat.jpg',
						s3Url: 'https://metadata-worker.watermelons.workers.dev/r2/imports/cat.jpg',
					},
				],
				createdAt: 1782000000000,
				updatedAt: 1782000000000,
			},
		],
		tags: [{ id: 'tag-1', name: 'video' }],
		itemTags: [{ itemId: 'item-1', tagId: 'tag-1' }],
		warnings: [],
		...overrides,
	};
}

async function jsonFetch(path: string, init: RequestInit = {}) {
	const request = new IncomingRequest(`https://share.test${path}`, init);
	const ctx = createExecutionContext();
	const response = await worker.fetch(request, testEnv, ctx);
	await waitOnExecutionContext(ctx);
	return response;
}

async function createOwner(token = ownerToken(crypto.randomUUID().replaceAll('-', ''))) {
	const response = await jsonFetch('/v1/share-owners', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ clientGeneratedToken: token }),
	});
	return { response, token, body: (await response.json()) as Record<string, unknown> };
}

async function createShare(token: string, snapshot = sampleSnapshot()) {
	const response = await jsonFetch('/v1/shares', {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json',
			Authorization: `Bearer ${token}`,
		},
		body: JSON.stringify({
			title: snapshot.title,
			sourceKind: snapshot.source.kind,
			sourceIds: snapshot.source.ids,
			snapshot,
		}),
	});
	return { response, body: (await response.json()) as Record<string, unknown> };
}

describe('share worker', () => {
	it('records a guest report once, blocks the same publisher across shares, and enforces takedowns on exports', async () => {
		const owner = await createOwner();
		const first = await createShare(owner.token);
		const second = await createShare(owner.token);
		const firstPath = new URL(String(first.body.publicUrl)).pathname;
		const secondPath = new URL(String(second.body.publicUrl)).pathname;
		const apiPath = firstPath.replace('/s/', '/v1/public-shares/');
		const viewer = { 'x-vs-share-viewer': crypto.randomUUID(), 'content-type': 'application/json' };
		const report = { method: 'POST', headers: viewer, body: JSON.stringify({ target: 'content', reason: 'harassment', version: 1 }) };
		expect((await jsonFetch(`${apiPath}wrong/report`, report)).status).toBe(404);
		expect((await jsonFetch(`${apiPath}/report`, report)).status).toBe(200);
		expect((await jsonFetch(`${apiPath}/report`, report)).status).toBe(200);
		const recorded = await testEnv.DB.prepare('SELECT version, reason FROM share_reports WHERE share_id = ?').bind(first.body.shareId).all();
		expect(recorded.results).toEqual([{ version: 1, reason: 'harassment' }]);
		expect((await jsonFetch(`${apiPath}/block`, { method: 'POST', headers: viewer })).status).toBe(200);
		expect((await jsonFetch(firstPath, { headers: viewer })).status).toBe(403);
		expect((await jsonFetch(secondPath, { headers: viewer })).status).toBe(403);
		expect((await jsonFetch(`${apiPath}/export.json`, { headers: viewer })).status).toBe(403);
		expect((await jsonFetch(secondPath)).status).toBe(200);
		expect((await jsonFetch(`${apiPath}/unblock`, { method: 'POST', headers: viewer })).status).toBe(200);
		expect((await jsonFetch(secondPath, { headers: viewer })).status).toBe(200);
		expect((await jsonFetch('/reports')).status).toBe(404);
		const admin = new ShareModerationAdmin(createExecutionContext(), testEnv);
		const queue = await admin.fetch(new Request('https://moderation.test/reports'));
		const { reports } = await queue.json<{ reports: { id: string }[] }>();
		expect(reports).toHaveLength(1);
		const detail = await admin.fetch(new Request(`https://moderation.test/reports/${reports[0]?.id}`));
		expect(await detail.json()).toMatchObject({ snapshot: { items: [{ title: 'Cat video' }] } });
		const resolved = await admin.fetch(new Request(`https://moderation.test/reports/${reports[0]?.id}`, {
			method: 'POST', body: JSON.stringify({ action: 'suspend', moderator: 'test-admin' }),
		}));
		expect(resolved.status).toBe(200);
		expect((await jsonFetch(firstPath)).status).toBe(410);
		expect((await jsonFetch(`${apiPath}/export.json`)).status).toBe(410);
		expect((await createShare(owner.token)).response.status).toBe(403);
		expect((await jsonFetch('/v1/share-owners/me', { method: 'DELETE', headers: { authorization: `Bearer ${owner.token}` } })).status).toBe(200);
		expect((await testEnv.DB.prepare('SELECT id FROM share_reports WHERE share_id = ?').bind(first.body.shareId).all()).results).toEqual([]);
	});

	it('creates an owner token record and creates a public share', async () => {
		const owner = await createOwner();
		expect(owner.response.status).toBe(200);
		expect(isOwnerIdFormat(owner.body.ownerId)).toBe(true);
		expect(String(owner.body.ownerId)).toBe(String(owner.body.ownerId).toLowerCase());
		expect(owner.body.token).toBeUndefined();

		const created = await createShare(owner.token);
		expect(created.response.status).toBe(200);
		expect(created.body).toMatchObject({
			version: 1,
			itemCount: 1,
			folderCount: 1,
		});
		expect(String(created.body.publicUrl)).toMatch(/^https:\/\/share\.test\/s\/pub_/);
	});

	it('handles a large (1000-item) share end to end via R2', async () => {
		const owner = await createOwner();
		const items = Array.from({ length: 1000 }, (_, i) => ({
			id: `item-${i}`,
			title: `Tab ${i}`,
			textContent: '',
			url: `https://example.com/page/${i}`,
			source: 'web',
			folderId: 'folder-1',
			spaceId: 'space-1',
			createdAt: 1782000000000,
			updatedAt: 1782000000000,
		}));
		const created = await createShare(owner.token, sampleSnapshot({ items, tags: [], itemTags: [] }));
		// Previously this tripped D1's 100-bound-parameter limit (1000 * 10 columns).
		expect(created.response.status).toBe(200);
		expect(created.body).toMatchObject({ version: 1, itemCount: 1000 });

		// The public viewer reads every item back from the R2 snapshot.
		const publicPath = new URL(String(created.body.publicUrl)).pathname;
		const view = await jsonFetch(publicPath);
		expect(view.status).toBe(200);
		const viewBody = (await view.json()) as { snapshot: { items: unknown[] } };
		expect(viewBody.snapshot.items.length).toBe(1000);
	});

	it('supports optional share expiry and enforces it on the public view', async () => {
		const owner = await createOwner();
		const snapshot = sampleSnapshot();
		const future = Date.now() + 3_600_000;

		// Create with a future expiry.
		const created = await jsonFetch('/v1/shares', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner.token}` },
			body: JSON.stringify({
				title: snapshot.title,
				sourceKind: snapshot.source.kind,
				sourceIds: snapshot.source.ids,
				snapshot,
				expiresAt: future,
			}),
		});
		expect(created.status).toBe(200);
		const createdBody = (await created.json()) as Record<string, any>;
		expect(createdBody.expiresAt).toBe(future);

		// A past expiry is rejected.
		const past = await jsonFetch('/v1/shares', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner.token}` },
			body: JSON.stringify({
				title: snapshot.title,
				sourceKind: snapshot.source.kind,
				sourceIds: snapshot.source.ids,
				snapshot,
				expiresAt: Date.now() - 1000,
			}),
		});
		expect(past.status).toBe(422);

		// The expiry endpoint can clear it.
		const cleared = await jsonFetch(`/v1/shares/${createdBody.shareId}/expiry`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner.token}` },
			body: JSON.stringify({ expiresAt: null }),
		});
		expect(cleared.status).toBe(200);
		expect(((await cleared.json()) as Record<string, any>).expiresAt).toBeNull();

		// An already-expired share returns 410 on the public view.
		const share = await createShare(owner.token);
		const publicUrl = new URL(String(share.body.publicUrl));
		await testEnv.DB.exec(
			`update shares set expires_at = ${Date.now() - 1000} where id = '${String(share.body.shareId)}'`
		);
		const expiredView = await jsonFetch(publicUrl.pathname);
		expect(expiredView.status).toBe(410);
	});

	it('adds and removes a PIN on an already-shared link', async () => {
		const owner = await createOwner();
		const share = await createShare(owner.token);
		const publicUrl = new URL(String(share.body.publicUrl));

		// No PIN initially.
		expect((await jsonFetch(publicUrl.pathname)).status).toBe(200);

		// Add a PIN to the existing share.
		const setPin = await jsonFetch(`/v1/shares/${String(share.body.shareId)}/pin`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner.token}` },
			body: JSON.stringify({ pin: 'secret12' }),
		});
		expect(setPin.status).toBe(200);
		expect(((await setPin.json()) as Record<string, any>).requiresPin).toBe(true);

		// Public view now requires the PIN.
		expect((await jsonFetch(publicUrl.pathname)).status).toBe(401);
		expect((await jsonFetch(publicUrl.pathname, { headers: { 'x-share-pin': 'secret12' } })).status).toBe(200);

		// Remove the PIN.
		const clearPin = await jsonFetch(`/v1/shares/${String(share.body.shareId)}/pin`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner.token}` },
			body: JSON.stringify({ pin: null }),
		});
		expect(clearPin.status).toBe(200);
		expect(((await clearPin.json()) as Record<string, any>).requiresPin).toBe(false);
		expect((await jsonFetch(publicUrl.pathname)).status).toBe(200);
	});

	it('has more than 10M case-insensitive owner id possibilities', () => {
		expect(OWNER_ID_POSSIBILITIES >= OWNER_ID_MIN_POSSIBILITIES).toBe(true);
		expect(OWNER_ID_POSSIBILITIES > 10_000_000n).toBe(true);
	});

	it('serves public share, tracks views, and revokes it', async () => {
		const owner = await createOwner();
		const created = await createShare(owner.token);
		const publicUrl = new URL(String(created.body.publicUrl));

		const viewOne = await jsonFetch(`${publicUrl.pathname}`, {
			headers: { 'CF-Connecting-IP': '203.0.113.10' },
		});
		expect(viewOne.status).toBe(200);
		const viewBody = (await viewOne.json()) as Record<string, any>;
		expect(viewBody.share.itemCount).toBe(1);
		expect(viewBody.snapshot.items[0].title).toBe('Cat video');

		const exportJson = await jsonFetch(`${publicUrl.pathname}.json`);
		expect(exportJson.status).toBe(200);
		expect(exportJson.headers.get('Content-Disposition')).toContain('attachment');
		const exportBody = (await exportJson.json()) as Record<string, any>;
		expect(exportBody.schemaVersion).toBe(1);
		expect(exportBody.items[0].title).toBe('Cat video');

		const detail = await jsonFetch(`/v1/shares/${created.body.shareId}`, {
			headers: { Authorization: `Bearer ${owner.token}` },
		});
		expect(detail.status).toBe(200);
		const detailBody = (await detail.json()) as Record<string, any>;
		expect(detailBody.analytics.totalViews).toBe(1);
		expect(detailBody.analytics.uniqueViewers).toBe(1);
		expect(detailBody.items[0].title).toBe('Cat video');

		const revoke = await jsonFetch(`/v1/shares/${created.body.shareId}/revoke`, {
			method: 'POST',
			headers: { Authorization: `Bearer ${owner.token}` },
		});
		expect(revoke.status).toBe(200);

		const revokedView = await jsonFetch(`${publicUrl.pathname}`);
		expect(revokedView.status).toBe(410);
		expect(await revokedView.json()).toMatchObject({ error: 'SHARE_REVOKED' });
	});

	it('protects a share with a PIN and enforces it on view + export', async () => {
		const owner = await createOwner();
		const snapshot = sampleSnapshot();
		const createResp = await jsonFetch('/v1/shares', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner.token}` },
			body: JSON.stringify({
				title: snapshot.title,
				sourceKind: snapshot.source.kind,
				sourceIds: snapshot.source.ids,
				snapshot,
				pin: '1379',
			}),
		});
		expect(createResp.status).toBe(200);
		const created = (await createResp.json()) as Record<string, any>;
		expect(created.requiresPin).toBe(true);
		const publicUrl = new URL(String(created.publicUrl));

		const noPin = await jsonFetch(publicUrl.pathname);
		expect(noPin.status).toBe(401);
		expect(await noPin.json()).toMatchObject({ error: 'PIN_REQUIRED' });

		const wrongPin = await jsonFetch(publicUrl.pathname, { headers: { 'x-share-pin': '0000' } });
		expect(wrongPin.status).toBe(403);
		expect(await wrongPin.json()).toMatchObject({ error: 'PIN_INVALID' });

		const okHeader = await jsonFetch(publicUrl.pathname, { headers: { 'x-share-pin': '1379' } });
		expect(okHeader.status).toBe(200);
		expect((await okHeader.json()).snapshot.items[0].title).toBe('Cat video');

		const okQueryExport = await jsonFetch(`${publicUrl.pathname}.json?pin=1379`);
		expect(okQueryExport.status).toBe(200);

		const exportNoPin = await jsonFetch(`${publicUrl.pathname}.json`);
		expect(exportNoPin.status).toBe(401);

		const list = await jsonFetch('/v1/shares', { headers: { Authorization: `Bearer ${owner.token}` } });
		const listBody = (await list.json()) as Record<string, any>;
		expect(listBody.shares[0].requiresPin).toBe(true);
	});

	it('rejects an invalid PIN format on create', async () => {
		const owner = await createOwner();
		const snapshot = sampleSnapshot();
		const resp = await jsonFetch('/v1/shares', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner.token}` },
			body: JSON.stringify({
				title: snapshot.title,
				sourceKind: snapshot.source.kind,
				sourceIds: snapshot.source.ids,
				snapshot,
				pin: 'ab',
			}),
		});
		expect(resp.status).toBe(422);
		expect(await resp.json()).toMatchObject({ error: 'PIN_INVALID' });
	});

	it('rejects snapshots with local OPFS media', async () => {
		const owner = await createOwner();
		const snapshot = sampleSnapshot({
			items: [
				{
					id: 'item-local',
					title: 'Local screenshot',
					url: 'https://example.com/local',
					source: 'web',
					media: [
						{
							type: 'image',
							storageType: 'opfs',
							opfsPath: 'media/local.png',
						},
					],
				},
			],
		});
		const created = await createShare(owner.token, snapshot);
		expect(created.response.status).toBe(422);
		expect(created.body.error).toBe('SNAPSHOT_INVALID');
	});

	it('requires client-generated owner tokens', async () => {
		const response = await jsonFetch('/v1/share-owners', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({}),
		});

		expect(response.status).toBe(422);
		expect(await response.json()).toMatchObject({ error: 'OWNER_TOKEN_REQUIRED' });
	});

	it('rejects malformed share bodies and unsafe top-level metadata', async () => {
		const owner = await createOwner();
		const nullBody = await jsonFetch('/v1/shares', {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				Authorization: `Bearer ${owner.token}`,
			},
			body: 'null',
		});
		expect(nullBody.status).toBe(400);
		expect(await nullBody.json()).toMatchObject({ error: 'REQUEST_INVALID' });

		const longDescription = await jsonFetch('/v1/shares', {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				Authorization: `Bearer ${owner.token}`,
			},
			body: JSON.stringify({
				description: 'x'.repeat(1001),
				snapshot: sampleSnapshot(),
			}),
		});
		expect(longDescription.status).toBe(422);
		expect(await longDescription.json()).toMatchObject({ error: 'SNAPSHOT_INVALID' });
	});
});

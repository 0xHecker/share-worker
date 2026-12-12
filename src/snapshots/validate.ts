import { HttpError } from '../http/errors';
import type { SharedPresentation, ShareSnapshotV1, ValidatedSnapshot } from './types';

const FORBIDDEN_KEYS = new Set([
	'userId',
	'passwordSalt',
	'passwordHash',
	'passwordIterations',
	'passwordVersion',
	'recoveryQuestion1',
	'recoveryQuestion2',
	'recoverySalt1',
	'recoverySalt2',
	'recoveryHash1',
	'recoveryHash2',
	'recoveryIterations1',
	'recoveryIterations2',
	'autoLockMs',
	'encryptionKey',
	'isDirty',
	'serverVersion',
	'isEmbedded',
	'vector_index',
	'vector_indexes',
	'isMetaFetched',
	'deletedAt',
	'opfsPath',
	'sourceHash',
	'modelVersion',
	'error',
]);

export const SHARE_LIMITS = {
	maxItemsPerShare: 2000,
	maxFoldersPerShare: 200,
	maxSnapshotBytes: 8_000_000,
	maxTitleChars: 160,
	maxDescriptionChars: 1000,
	maxTextContentCharsPerItem: 20_000,
	maxMediaPerItem: 20,
};

export function validateSnapshot(value: unknown): ValidatedSnapshot {
	if (!value || typeof value !== 'object') {
		throw new HttpError(422, 'SNAPSHOT_INVALID', 'Snapshot must be an object.');
	}
	assertNoForbiddenKeys(value);

	const snapshot = value as ShareSnapshotV1;
	if (snapshot.schemaVersion !== 1) throw new HttpError(422, 'SNAPSHOT_INVALID', 'Unsupported snapshot schema.');
	if (!isNonEmptyString(snapshot.title)) throw new HttpError(422, 'SNAPSHOT_INVALID', 'Snapshot title required.');
	if (snapshot.title.length > SHARE_LIMITS.maxTitleChars) {
		throw new HttpError(422, 'SNAPSHOT_INVALID', 'Snapshot title too long.');
	}
	if (snapshot.description && snapshot.description.length > SHARE_LIMITS.maxDescriptionChars) {
		throw new HttpError(422, 'SNAPSHOT_INVALID', 'Snapshot description too long.');
	}
	if (!snapshot.source || !['folder', 'folders', 'items'].includes(snapshot.source.kind)) {
		throw new HttpError(422, 'SNAPSHOT_INVALID', 'Snapshot source invalid.');
	}
	if (!Array.isArray(snapshot.source.ids) || snapshot.source.ids.length === 0) {
		throw new HttpError(422, 'SNAPSHOT_INVALID', 'Snapshot source ids required.');
	}
	if (!Array.isArray(snapshot.items)) throw new HttpError(422, 'SNAPSHOT_INVALID', 'Snapshot items required.');
	if (!Array.isArray(snapshot.folders)) throw new HttpError(422, 'SNAPSHOT_INVALID', 'Snapshot folders required.');
	if (!Array.isArray(snapshot.spaces)) throw new HttpError(422, 'SNAPSHOT_INVALID', 'Snapshot spaces required.');
	if (!Array.isArray(snapshot.tags)) throw new HttpError(422, 'SNAPSHOT_INVALID', 'Snapshot tags required.');
	if (!Array.isArray(snapshot.itemTags)) throw new HttpError(422, 'SNAPSHOT_INVALID', 'Snapshot itemTags required.');

	if (snapshot.items.length > SHARE_LIMITS.maxItemsPerShare) {
		throw new HttpError(413, 'SNAPSHOT_TOO_LARGE', 'Too many items in share.');
	}
	if (snapshot.folders.length > SHARE_LIMITS.maxFoldersPerShare) {
		throw new HttpError(413, 'SNAPSHOT_TOO_LARGE', 'Too many folders in share.');
	}

	for (const item of snapshot.items) validateItem(item);
	if (snapshot.presentation !== undefined) validatePresentation(snapshot.presentation, new Set(snapshot.items.map((item) => item.id)));

	const snapshotJson = JSON.stringify(snapshot);
	if (new TextEncoder().encode(snapshotJson).byteLength > SHARE_LIMITS.maxSnapshotBytes) {
		throw new HttpError(413, 'SNAPSHOT_TOO_LARGE', 'Snapshot JSON too large.');
	}

	return {
		snapshot,
		snapshotJson,
		itemCount: snapshot.items.length,
		folderCount: snapshot.folders.length,
	};
}

function validateItem(item: ShareSnapshotV1['items'][number]): void {
	if (!isNonEmptyString(item.id)) throw new HttpError(422, 'SNAPSHOT_INVALID', 'Item id required.');
	if (!isNonEmptyString(item.title)) throw new HttpError(422, 'SNAPSHOT_INVALID', 'Item title required.');
	if (!isNonEmptyString(item.url)) throw new HttpError(422, 'SNAPSHOT_INVALID', 'Item url required.');
	if (!isNonEmptyString(item.source)) throw new HttpError(422, 'SNAPSHOT_INVALID', 'Item source required.');
	if (item.textContent && item.textContent.length > SHARE_LIMITS.maxTextContentCharsPerItem) {
		throw new HttpError(422, 'SNAPSHOT_INVALID', 'Item textContent too long.');
	}
	const media = item.media || [];
	if (media.length > SHARE_LIMITS.maxMediaPerItem) {
		throw new HttpError(422, 'SNAPSHOT_INVALID', 'Too much media on one item.');
	}
	for (const entry of media) {
		if ((entry as { storageType?: string }).storageType === 'opfs') {
			throw new HttpError(422, 'SNAPSHOT_HAS_LOCAL_MEDIA', 'OPFS media must be promoted before sharing.');
		}
	}
}

const MAX_SPOTS = 60;

/** A place, recipe or collection header: known kinds only, sane sizes, https links, and saves that are in the link. */
function validatePresentation(value: unknown, itemIds: Set<string>): void {
	const invalid = (detail: string) => new HttpError(422, 'SNAPSHOT_INVALID', `Presentation ${detail}.`);
	const presentation = value as SharedPresentation;
	const text = (entry: unknown, max: number) => typeof entry === 'string' && entry.trim().length > 0 && entry.length <= max;
	const link = (entry: unknown) => entry === undefined || (typeof entry === 'string' && entry.length <= 2_000 && /^https:\/\//.test(entry));
	const list = (entry: unknown, max: number, each: number) =>
		Array.isArray(entry) && entry.length <= max && entry.every((line) => text(line, each));
	if (!presentation || typeof presentation !== 'object') throw invalid('invalid');
	if (presentation.kind === 'collection') {
		if (!text(presentation.name, SHARE_LIMITS.maxTitleChars)) throw invalid('name invalid');
		if (presentation.note !== undefined && !text(presentation.note, SHARE_LIMITS.maxDescriptionChars)) throw invalid('note invalid');
		return;
	}
	if (presentation.kind === 'recipe') {
		const recipe = presentation.recipe;
		if (!recipe || !text(recipe.name, 200) || !itemIds.has(recipe.saveId)) throw invalid('recipe invalid');
		if (!link(recipe.imageUrl)) throw invalid('recipe image invalid');
		if (!list(recipe.ingredients, 80, 300) || !list(recipe.tips, 20, 400)) throw invalid('recipe lists invalid');
		if (!Array.isArray(recipe.steps) || recipe.steps.length > 60 || !recipe.steps.every((step) => step && text(step.text, 1_200))) {
			throw invalid('recipe steps invalid');
		}
		return;
	}
	if (presentation.kind === 'places') {
		if (!text(presentation.name, 200) || !Array.isArray(presentation.spots) || !presentation.spots.length || presentation.spots.length > MAX_SPOTS) {
			throw invalid('places invalid');
		}
		for (const spot of presentation.spots) {
			if (!spot || !text(spot.name, 200) || typeof spot.mapsUrl !== 'string' || !link(spot.mapsUrl) || typeof spot.directionsUrl !== 'string' || !link(spot.directionsUrl) || !link(spot.photoUrl)) throw invalid('spot invalid');
			if (!list(spot.recommends, 8, 120)) throw invalid('spot recommendations invalid');
			if (!Array.isArray(spot.saveIds) || !spot.saveIds.every((id) => itemIds.has(id))) throw invalid('spot saves invalid');
		}
		return;
	}
	throw invalid('kind unknown');
}

function assertNoForbiddenKeys(value: unknown, path = 'snapshot'): void {
	if (!value || typeof value !== 'object') return;
	if (Array.isArray(value)) {
		value.forEach((item, index) => assertNoForbiddenKeys(item, `${path}[${index}]`));
		return;
	}
	for (const [key, child] of Object.entries(value)) {
		if (FORBIDDEN_KEYS.has(key)) {
			throw new HttpError(422, 'SNAPSHOT_INVALID', `Forbidden field ${path}.${key}.`);
		}
		assertNoForbiddenKeys(child, `${path}.${key}`);
	}
}

function isNonEmptyString(value: unknown): value is string {
	return typeof value === 'string' && value.trim().length > 0;
}

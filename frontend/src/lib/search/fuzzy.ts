import fuzzysort from "fuzzysort";
import type { SharedItem } from "#/lib/share/types";

type Prepared = ReturnType<typeof fuzzysort.prepare>;

/** Concatenated searchable text for an item (title, body, OCR, url, author, tags). */
const buildHaystack = (item: SharedItem, tags: string[]): string =>
	[
		item.title,
		item.textContent,
		item.ocrText,
		item.url,
		item.authorUsername,
		tags.join(" "),
	]
		.filter(Boolean)
		.join(" ");

export type SearchIndex = {
	itemById: Map<string, SharedItem>;
	/** Lower-cased haystack per item, reused for boolean/exclude substring checks. */
	hayById: Map<string, string>;
	/** fuzzysort-prepared targets, built once per scope and reused per keystroke. */
	prepared: Array<{ id: string; hay: Prepared }>;
};

/**
 * Build the per-scope search index once. fuzzysort.prepare() caches the target
 * so repeated go() calls (every keystroke) stay cheap even at 1000+ items.
 */
export const buildSearchIndex = (
	items: SharedItem[],
	itemTagNames: Map<string, string[]>,
): SearchIndex => {
	const itemById = new Map<string, SharedItem>();
	const hayById = new Map<string, string>();
	const prepared: Array<{ id: string; hay: Prepared }> = [];
	for (const item of items) {
		const hay = buildHaystack(item, itemTagNames.get(item.id) || []);
		itemById.set(item.id, item);
		hayById.set(item.id, hay.toLowerCase());
		prepared.push({ id: item.id, hay: fuzzysort.prepare(hay) });
	}
	return { itemById, hayById, prepared };
};

/**
 * Fuzzy-match a free-text query against the index, returning item ids best-match
 * first. Lenient by design ("barely works" typo tolerance) but fast and tiny.
 * Empty query returns all ids in original order.
 */
export const fuzzyMatchIds = (query: string, index: SearchIndex): string[] => {
	const q = query.trim();
	if (!q) return index.prepared.map((p) => p.id);
	const results = fuzzysort.go(q, index.prepared, {
		key: "hay",
		limit: 2000,
		threshold: 0.2,
	});
	return results.map((r) => r.obj.id);
};

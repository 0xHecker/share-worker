import type { SharedItem, ShareSnapshotV1 } from "#/lib/share/types";
import type {
	QueryAnalysis,
	QueryAssistCatalogs,
	QueryTextExpression,
} from "./contracts";
import { fuzzyMatchIds, type SearchIndex } from "./fuzzy";

/** Normalised, www-stripped hostname for domain filtering/suggestions. */
export const hostnameOf = (url: string): string => {
	try {
		return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
	} catch {
		return url.toLowerCase();
	}
};

/** itemId -> [tagName, ...] resolved from the snapshot's tags + itemTags. */
export const buildItemTagNames = (
	snapshot: ShareSnapshotV1,
): Map<string, string[]> => {
	const tagNameById = new Map(snapshot.tags.map((t) => [t.id, t.name]));
	const map = new Map<string, string[]>();
	for (const link of snapshot.itemTags) {
		const name = tagNameById.get(link.tagId);
		if (!name) continue;
		const existing = map.get(link.itemId);
		if (existing) existing.push(name);
		else map.set(link.itemId, [name]);
	}
	return map;
};

export type ItemTagChip = { name: string; color?: string | null };

/** itemId -> [{ name, color }, ...] for rendering colored tag chips in the viewer. */
export const buildItemTagChips = (
	snapshot: ShareSnapshotV1,
): Map<string, ItemTagChip[]> => {
	const tagById = new Map(
		snapshot.tags.map((t) => [t.id, { name: t.name, color: t.color ?? null }]),
	);
	const map = new Map<string, ItemTagChip[]>();
	for (const link of snapshot.itemTags) {
		const tag = tagById.get(link.tagId);
		if (!tag) continue;
		const existing = map.get(link.itemId);
		if (existing) existing.push(tag);
		else map.set(link.itemId, [tag]);
	}
	return map;
};

/** Suggestion catalogs derived entirely from the offline snapshot. */
export const buildCatalogs = (
	snapshot: ShareSnapshotV1,
): QueryAssistCatalogs => {
	const sources = Array.from(new Set(snapshot.items.map((i) => i.source)));
	const domains = Array.from(
		new Set(snapshot.items.map((i) => hostnameOf(i.url)).filter(Boolean)),
	);
	const authors = Array.from(
		new Set(
			snapshot.items
				.map((i) => i.authorUsername)
				.filter((a): a is string => !!a),
		),
	);
	return {
		sources,
		spaces: snapshot.spaces.map((s) => ({ id: s.id, name: s.name })),
		folders: snapshot.folders.map((f) => ({ id: f.id, name: f.name })),
		tags: snapshot.tags.map((t) => ({ id: t.id, name: t.name })),
		domains,
		authors,
		recentQueries: [],
	};
};

const evalExpr = (expr: QueryTextExpression, haystack: string): boolean => {
	switch (expr.type) {
		case "TERM":
			return haystack.includes(expr.value.toLowerCase());
		case "NOT":
			return !evalExpr(expr.child, haystack);
		case "AND":
			return expr.children.every((child) => evalExpr(child, haystack));
		case "OR":
			return expr.children.some((child) => evalExpr(child, haystack));
		default:
			return true;
	}
};

const mediaTypesOf = (item: SharedItem): Set<"image" | "video" | "media"> => {
	const set = new Set<"image" | "video" | "media">();
	if (item.displayImageUrl) set.add("image");
	for (const m of item.media || []) {
		if (m.type === "image") set.add("image");
		else if (m.type === "video") set.add("video");
	}
	if (set.size > 0) set.add("media");
	return set;
};

/**
 * Apply a parsed QueryAnalysis to the scoped items, fully offline:
 * - structured filters (sources/spaces/folders/tags/domains/authors/media/dates/counts)
 * - explicit boolean queries (AND/OR/NOT/-) matched exactly against the haystack
 * - plain free-text matched FUZZILY by default (fuzzysort), best-match-first
 * The SearchIndex is prepared once per scope so this stays fast at 1000+ items.
 */
export const filterSharedItems = (
	items: SharedItem[],
	analysis: QueryAnalysis,
	itemTagNames: Map<string, string[]>,
	index: SearchIndex,
): SharedItem[] => {
	const f = analysis.filters;
	const expr = analysis.textExpression;
	const groups = analysis.textGroups;
	const excluded = analysis.excludedTerms.map((t) => t.toLowerCase());

	const wantSources = new Set(f.sources);
	const exclSources = new Set(f.excludeSources);
	const wantSpaces = new Set(f.spaceIds);
	const exclSpaces = new Set(f.excludeSpaceIds);
	const wantFolders = new Set(f.folderIds);
	const exclFolders = new Set(f.excludeFolderIds);
	const wantTags = f.tagNames.map((t) => t.toLowerCase());
	const exclTags = f.excludeTagNames.map((t) => t.toLowerCase());
	const wantDomains = f.domains.map((d) => d.toLowerCase());
	const exclDomains = f.excludeDomains.map((d) => d.toLowerCase());
	const wantAuthors = f.authors.map((a) => a.toLowerCase());
	const exclAuthors = f.excludeAuthors.map((a) => a.toLowerCase());

	const passes = (item: SharedItem): boolean => {
		if (wantSources.size > 0 && !wantSources.has(item.source)) return false;
		if (exclSources.has(item.source)) return false;

		if (wantSpaces.size > 0 && !wantSpaces.has(item.spaceId)) return false;
		if (exclSpaces.has(item.spaceId)) return false;

		if (wantFolders.size > 0 && !wantFolders.has(item.folderId)) return false;
		if (exclFolders.has(item.folderId)) return false;

		if (wantTags.length > 0 || exclTags.length > 0) {
			const tagNames = (itemTagNames.get(item.id) || []).map((t) =>
				t.toLowerCase(),
			);
			if (
				wantTags.length > 0 &&
				!wantTags.every((want) => tagNames.some((name) => name.includes(want)))
			)
				return false;
			if (
				exclTags.length > 0 &&
				exclTags.some((excl) => tagNames.some((name) => name.includes(excl)))
			)
				return false;
		}

		if (wantDomains.length > 0 || exclDomains.length > 0) {
			const host = hostnameOf(item.url);
			if (
				wantDomains.length > 0 &&
				!wantDomains.some((domain) => host.includes(domain))
			)
				return false;
			if (exclDomains.length > 0 && exclDomains.some((d) => host.includes(d)))
				return false;
		}

		if (wantAuthors.length > 0 || exclAuthors.length > 0) {
			const author = (item.authorUsername || "").toLowerCase();
			if (
				wantAuthors.length > 0 &&
				!wantAuthors.some((want) => author.includes(want))
			)
				return false;
			if (exclAuthors.length > 0 && exclAuthors.some((a) => author.includes(a)))
				return false;
		}

		if (f.hasAny.length > 0 || f.excludeHasAny.length > 0) {
			const mediaTypes = mediaTypesOf(item);
			if (f.hasAny.length > 0 && !f.hasAny.some((h) => mediaTypes.has(h)))
				return false;
			if (f.excludeHasAny.some((h) => mediaTypes.has(h))) return false;
		}

		// The snapshot intentionally omits favourites, so is:favorite matches none.
		if (f.favoritesOnly) return false;

		if (f.dateFrom !== undefined && item.createdAt < f.dateFrom) return false;
		if (f.dateTo !== undefined && item.createdAt > f.dateTo) return false;
		if (f.createdFrom !== undefined && item.createdAt < f.createdFrom)
			return false;
		if (f.createdTo !== undefined && item.createdAt > f.createdTo) return false;
		if (f.updatedFrom !== undefined && item.updatedAt < f.updatedFrom)
			return false;
		if (f.updatedTo !== undefined && item.updatedAt > f.updatedTo) return false;

		if (f.likesMin !== undefined && (item.likes ?? 0) < f.likesMin)
			return false;
		if (f.likesMax !== undefined && (item.likes ?? 0) > f.likesMax)
			return false;
		if (f.upvotesMin !== undefined && (item.upvotes ?? 0) < f.upvotesMin)
			return false;
		if (f.upvotesMax !== undefined && (item.upvotes ?? 0) > f.upvotesMax)
			return false;

		// Text: explicit boolean uses exact matching; plain exclusions are substring.
		const hay = index.hayById.get(item.id) || "";
		if (expr) {
			if (!evalExpr(expr, hay)) return false;
		} else {
			for (const term of excluded) {
				if (hay.includes(term)) return false;
			}
		}
		return true;
	};

	const base = items.filter(passes);

	// Plain positive free-text -> fuzzy ranking (default), best-match-first.
	if (!expr && groups.length > 0) {
		const allowed = new Set(base.map((i) => i.id));
		const ranked: SharedItem[] = [];
		for (const id of fuzzyMatchIds(analysis.freeText, index)) {
			if (!allowed.has(id)) continue;
			const item = index.itemById.get(id);
			if (item) ranked.push(item);
		}
		return ranked;
	}

	const sortBy = analysis.directives.sortBy;
	if (sortBy && sortBy !== "relevance") {
		const order = analysis.directives.sortOrder === "asc" ? 1 : -1;
		base.sort((a, b) => {
			let cmp = 0;
			if (sortBy === "createdAt") cmp = a.createdAt - b.createdAt;
			else if (sortBy === "updatedAt") cmp = a.updatedAt - b.updatedAt;
			else if (sortBy === "title") cmp = a.title.localeCompare(b.title);
			else if (sortBy === "source") cmp = a.source.localeCompare(b.source);
			return cmp * order;
		});
	}

	return base;
};

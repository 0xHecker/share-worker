import type { SharedFolder, SharedItem, SharedSpace } from "#/lib/share/types";

const compareFolderItems = (a: SharedItem, b: SharedItem) => {
	return b.createdAt - a.createdAt;
};

export const groupItemsByFolder = (
	folders: readonly Pick<SharedFolder, "id">[],
	items: readonly SharedItem[],
): Map<string, SharedItem[]> => {
	const itemsByFolder = new Map<string, SharedItem[]>();

	for (const folder of folders) {
		itemsByFolder.set(folder.id, []);
	}

	for (const item of items) {
		const bucket = itemsByFolder.get(item.folderId);
		if (bucket) bucket.push(item);
	}

	for (const bucket of itemsByFolder.values()) {
		bucket.sort(compareFolderItems);
	}

	return itemsByFolder;
};

const sortBySortOrder = <T extends { sortOrder?: number; id: string }>(
	list: T[],
): T[] =>
	[...list].sort((a, b) => {
		const ao = a.sortOrder ?? Number.MAX_SAFE_INTEGER;
		const bo = b.sortOrder ?? Number.MAX_SAFE_INTEGER;
		if (ao !== bo) return ao - bo;
		return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
	});

export const sortFolders = (list: SharedFolder[]): SharedFolder[] =>
	sortBySortOrder(list);

export const sortSpaces = (list: SharedSpace[]): SharedSpace[] =>
	sortBySortOrder(list);

export const buildFolderChildren = (
	folders: SharedFolder[],
): Map<string | null, SharedFolder[]> => {
	const map = new Map<string | null, SharedFolder[]>();
	for (const folder of folders) {
		const key = folder.parentId ?? null;
		const list = map.get(key) || [];
		list.push(folder);
		map.set(key, list);
	}
	for (const list of map.values()) {
		sortFolders(list);
	}
	return map;
};

export const sortSidebarFolders = sortFolders;

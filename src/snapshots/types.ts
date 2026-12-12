export type ShareSourceKind = 'folder' | 'folders' | 'items';

export type SharedMediaOcr = {
	text?: string;
	confidence?: number | null;
	lineCount?: number;
	extractedAt?: number;
	language?: string;
	engine?: string;
};

export type SharedMedia = {
	type: 'image' | 'video' | 'audio';
	originalUrl?: string;
	storageType: 'hotlink' | 's3';
	s3Url?: string;
	embedUrl?: string;
	embedType?: 'iframe';
	thumbnailUrl?: string;
	altText?: string;
	titleText?: string;
	ariaLabel?: string;
	pageUrl?: string;
	pageTitle?: string;
	siteName?: string;
	faviconUrl?: string;
	width?: number;
	height?: number;
	capturedAt?: number;
	ocr?: SharedMediaOcr;
};

export type SharedItem = {
	id: string;
	title: string;
	textContent?: string;
	ocrText?: string;
	url: string;
	source: string;
	folderId?: string;
	spaceId?: string;
	authorUsername?: string;
	likes?: number;
	upvotes?: number;
	media?: SharedMedia[];
	iconUrl?: string;
	displayImageUrl?: string;
	createdAt?: number;
	updatedAt?: number;
};

export type SharedFolder = {
	id: string;
	name: string;
	spaceId?: string;
	parentId?: string | null;
	type?: 'folder' | 'tab_group';
	sortOrder?: number;
};

export type SharedSpace = {
	id: string;
	name: string;
	slug?: string;
	sortOrder?: number;
};

export type SharedTag = {
	id: string;
	name: string;
	color?: string | null;
};

export type SharedItemTag = {
	itemId: string;
	tagId: string;
};

export type ShareSnapshotWarning = {
	code: string;
	itemId?: string;
	detail?: string;
};

export type ShareSnapshotV1 = {
	schemaVersion: 1;
	title: string;
	description?: string;
	createdAt: number;
	source: {
		kind: ShareSourceKind;
		ids: string[];
	};
	spaces: SharedSpace[];
	folders: SharedFolder[];
	items: SharedItem[];
	tags: SharedTag[];
	itemTags: SharedItemTag[];
	warnings?: ShareSnapshotWarning[];
	/** Who made the link, when their account has a display name. */
	sharedBy?: { name: string };
	presentation?: SharedPresentation;
};
/** One place in a shared place link. */
export type SharedSpot = {
	name: string;
	category?: string;
	address?: string;
	rating?: number;
	reviewCount?: number;
	price?: string;
	photoUrl?: string;
	mapsUrl: string;
	directionsUrl: string;
	recommends: string[];
	quote?: string;
	saveIds: string[];
};

export type SharedRecipe = {
	name: string;
	imageUrl?: string;
	totalMinutes?: number;
	servings?: number;
	yield?: string;
	ingredients: string[];
	steps: { text: string; section?: string }[];
	tips: string[];
	saveId: string;
};

/** What a link from the app is, when it is more than saves: a collection, places or a recipe. */
export type SharedPresentation =
	| { kind: 'collection'; name: string; note?: string }
	| { kind: 'places'; name: string; within?: string; spots: SharedSpot[] }
	| { kind: 'recipe'; recipe: SharedRecipe };


export type ValidatedSnapshot = {
	snapshot: ShareSnapshotV1;
	snapshotJson: string;
	itemCount: number;
	folderCount: number;
};

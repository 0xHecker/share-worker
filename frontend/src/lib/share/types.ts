export type ShareSource =
	| "web"
	| "twitter"
	| "reddit"
	| "note"
	| "youtube"
	| "instagram"
	| "tiktok"
	| "substack"
	| "linkedin"
	| "github"
	| "article";

export type MediaOcrMetadata = {
	status: "pending" | "processing" | "done" | "error" | "skipped";
	text?: string;
	confidence?: number | null;
	lineCount?: number;
	extractedAt?: number;
	language?: string;
	engine?: string;
};

export type SharedMedia = {
	type: "image" | "video" | "audio";
	originalUrl: string;
	storageType: "hotlink" | "s3";
	s3Url?: string;
	embedUrl?: string;
	embedType?: "iframe";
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
	ocr?: MediaOcrMetadata;
};

export type SharedItem = {
	id: string;
	title: string;
	textContent: string;
	ocrText?: string;
	url: string;
	source: ShareSource;
	folderId: string;
	spaceId: string;
	authorUsername?: string;
	likes?: number;
	upvotes?: number;
	media?: SharedMedia[];
	iconUrl?: string;
	displayImageUrl?: string;
	createdAt: number;
	updatedAt: number;
};

export type SharedFolder = {
	id: string;
	name: string;
	spaceId: string;
	parentId: string | null;
	type: "folder" | "tab_group";
	sortOrder: number;
};

export type SharedSpace = {
	id: string;
	name: string;
	slug: string;
	sortOrder: number;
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
	code: "MEDIA_NOT_SHARED";
	itemId: string;
	detail: string;
};

export type ShareSnapshotV1 = {
	schemaVersion: 1;
	title: string;
	description?: string;
	createdAt: number;
	source: {
		kind: "folder" | "folders" | "items";
		ids: string[];
	};
	spaces: SharedSpace[];
	folders: SharedFolder[];
	items: SharedItem[];
	tags: SharedTag[];
	itemTags: SharedItemTag[];
	warnings: ShareSnapshotWarning[];
	/** Who made the link, when their Vibesearch account has a display name. */
	sharedBy?: { name: string };
	/** A collection, places or a recipe; the saves stay underneath. */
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
	| { kind: "collection"; name: string; note?: string }
	| { kind: "places"; name: string; within?: string; spots: SharedSpot[] }
	| { kind: "recipe"; recipe: SharedRecipe };


export type PublicShareResponse =
	| {
			status: "active";
			share: {
				title: string;
				description: string;
				version: number;
				itemCount: number;
				folderCount: number;
				createdAt: number;
				updatedAt: number;
			};
			snapshot: ShareSnapshotV1;
	  }
	| {
			status: "revoked";
			error: "SHARE_REVOKED" | "SHARE_EXPIRED";
	  }
	| {
			status: "not_found";
			error: string;
	  }
	| { status: "pin_required" }
	| { status: "pin_invalid"; error: string }
	| { status: "blocked" };

export type PublicExportResponse = ShareSnapshotV1;

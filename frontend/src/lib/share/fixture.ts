import type {
	SharedItem,
	ShareSnapshotV1,
	ShareSource,
} from "#/lib/share/types";

/**
 * Deterministic preview snapshot used by the dev-only /preview route and the
 * screenshot harness. Includes varied sources, media/images, author + social
 * counts, tags, and a large generated group to exercise list virtualization
 * and offline filter performance at 1000+ tabs.
 */

const DAY = 86_400_000;
const BASE = Date.UTC(2026, 5, 1); // 2026-06-01

const SPACE_PUBLIC = "space_public_default";
const SPACE_RESEARCH = "space_research";

const SOURCES: ShareSource[] = [
	"web",
	"twitter",
	"reddit",
	"youtube",
	"github",
	"article",
	"note",
	"linkedin",
];

const img = (seed: string, w = 600, h = 400) =>
	`https://picsum.photos/seed/${seed}/${w}/${h}`;

const curated: SharedItem[] = [
	{
		id: "i_ai_paper",
		title:
			"Attention Is All You Need — the transformer paper that started it all",
		textContent:
			"The dominant sequence transduction models are based on complex recurrent or convolutional neural networks. We propose the Transformer, based solely on attention mechanisms.",
		ocrText: "",
		url: "https://arxiv.org/abs/1706.03762",
		source: "article",
		folderId: "f_research",
		spaceId: SPACE_RESEARCH,
		authorUsername: "vaswani",
		likes: 1240,
		upvotes: 980,
		iconUrl: "https://arxiv.org/favicon.ico",
		displayImageUrl: img("transformer"),
		media: [
			{
				type: "image",
				originalUrl: img("transformer"),
				storageType: "hotlink",
				thumbnailUrl: img("transformer", 300, 200),
				altText: "Transformer architecture diagram",
			},
		],
		createdAt: BASE - 2 * DAY,
		updatedAt: BASE - 2 * DAY,
	},
	{
		id: "i_x_thread",
		title: "A thread on shipping fast without breaking everything",
		textContent:
			"1/ Ship small. 2/ Measure. 3/ Roll back fast. The teams that win are the ones that reduce the cost of being wrong.",
		ocrText: "",
		url: "https://x.com/swyx/status/1",
		source: "twitter",
		folderId: "f_news",
		spaceId: SPACE_PUBLIC,
		authorUsername: "swyx",
		likes: 3200,
		upvotes: 0,
		iconUrl: "https://abs.twimg.com/favicons/twitter.2.ico",
		displayImageUrl: img("shipfast"),
		media: [
			{
				type: "image",
				originalUrl: img("shipfast"),
				storageType: "hotlink",
				altText: "Ship fast thread",
			},
		],
		createdAt: BASE - 3 * DAY,
		updatedAt: BASE - 3 * DAY,
	},
	{
		id: "i_reddit",
		title: "r/programming — What's a tool you wish you'd adopted earlier?",
		textContent:
			"Top answers: ripgrep, fzf, direnv, and just. Honorable mentions to tmux and lazygit.",
		ocrText: "",
		url: "https://reddit.com/r/programming/comments/x",
		source: "reddit",
		folderId: "f_news",
		spaceId: SPACE_PUBLIC,
		authorUsername: "u/devtools",
		likes: 0,
		upvotes: 1500,
		iconUrl: "https://www.reddit.com/favicon.ico",
		media: [],
		createdAt: BASE - 4 * DAY,
		updatedAt: BASE - 4 * DAY,
	},
	{
		id: "i_yt",
		title: "Building a search engine from scratch (YouTube)",
		textContent:
			"We implement an inverted index, BM25 ranking, and a tiny query parser in an afternoon.",
		ocrText: "",
		url: "https://youtube.com/watch?v=abcd1234",
		source: "youtube",
		folderId: "f_media",
		spaceId: SPACE_PUBLIC,
		authorUsername: "Tsoding",
		likes: 22000,
		upvotes: 0,
		iconUrl: "https://www.youtube.com/favicon.ico",
		displayImageUrl: img("searchengine", 640, 360),
		media: [
			{
				type: "video",
				originalUrl: "https://youtube.com/watch?v=abcd1234",
				storageType: "hotlink",
				embedUrl: "https://www.youtube.com/embed/abcd1234",
				embedType: "iframe",
				thumbnailUrl: img("searchengine", 640, 360),
				width: 1280,
				height: 720,
			},
		],
		createdAt: BASE - 5 * DAY,
		updatedAt: BASE - 5 * DAY,
	},
	{
		id: "i_gh",
		title: "tanstack/router — Type-safe routing for React",
		textContent:
			"Fully type-safe router with first-class search-param APIs, loaders, and SSR via TanStack Start.",
		ocrText: "",
		url: "https://github.com/tanstack/router",
		source: "github",
		folderId: "f_research",
		spaceId: SPACE_RESEARCH,
		authorUsername: "tannerlinsley",
		likes: 0,
		upvotes: 0,
		iconUrl: "https://github.com/favicon.ico",
		media: [],
		createdAt: BASE - 6 * DAY,
		updatedAt: BASE - 6 * DAY,
	},
	{
		id: "i_note",
		title: "Reading list — June",
		textContent:
			"Books: The Mom Test, Shape Up, A Philosophy of Software Design. Articles: see tagged must-read.",
		ocrText: "",
		url: "vibesearch://note/june",
		source: "note",
		folderId: "f_research",
		spaceId: SPACE_RESEARCH,
		likes: 0,
		upvotes: 0,
		media: [],
		createdAt: BASE - 7 * DAY,
		updatedAt: BASE - 7 * DAY,
	},
	{
		id: "i_design",
		title: "Refactoring UI — practical visual design for engineers",
		textContent:
			"Start with too much white space, then remove it. Establish a spacing and type scale. Use color to communicate hierarchy.",
		ocrText: "",
		url: "https://refactoringui.com",
		source: "web",
		folderId: "f_media",
		spaceId: SPACE_PUBLIC,
		authorUsername: "steveschoger",
		likes: 0,
		upvotes: 0,
		iconUrl: "https://refactoringui.com/favicon.ico",
		displayImageUrl: img("refactoringui"),
		media: [
			{
				type: "image",
				originalUrl: img("refactoringui"),
				storageType: "hotlink",
				altText: "Refactoring UI cover",
			},
			{
				type: "image",
				originalUrl: img("refactoringui2"),
				storageType: "hotlink",
				altText: "Refactoring UI spread",
			},
		],
		createdAt: BASE - 8 * DAY,
		updatedAt: BASE - 8 * DAY,
	},
	{
		id: "i_li",
		title: "We're hiring senior product engineers",
		textContent:
			"Remote-first, async-friendly, ship-to-prod-on-day-one culture. Come build delightful software.",
		ocrText: "",
		url: "https://linkedin.com/posts/example",
		source: "linkedin",
		folderId: "f_news",
		spaceId: SPACE_PUBLIC,
		authorUsername: "Jane Doe",
		likes: 412,
		upvotes: 0,
		iconUrl: "https://www.linkedin.com/favicon.ico",
		media: [],
		createdAt: BASE - 9 * DAY,
		updatedAt: BASE - 9 * DAY,
	},
];

const buildBigGroup = (count: number): SharedItem[] => {
	const items: SharedItem[] = [];
	for (let i = 0; i < count; i++) {
		const source = SOURCES[i % SOURCES.length];
		const hasImage = i % 5 === 0;
		items.push({
			id: `big_${i}`,
			title: `Saved tab #${i + 1} — ${source} resource on web performance and tooling`,
			textContent: `Item ${i + 1} captured for the large-collection performance test. Source ${source}.`,
			ocrText: "",
			url: `https://example.com/page/${i}`,
			source,
			folderId: "f_big",
			spaceId: SPACE_PUBLIC,
			authorUsername: i % 3 === 0 ? `author_${i % 17}` : undefined,
			likes: i % 7 === 0 ? i * 3 : 0,
			upvotes: i % 11 === 0 ? i : 0,
			iconUrl: undefined,
			displayImageUrl: hasImage ? img(`big${i}`, 480, 320) : undefined,
			media: hasImage
				? [
						{
							type: "image",
							originalUrl: img(`big${i}`, 480, 320),
							storageType: "hotlink",
							altText: `Preview ${i}`,
						},
					]
				: [],
			createdAt: BASE - (i % 90) * DAY,
			updatedAt: BASE - (i % 90) * DAY,
		});
	}
	return items;
};

export const buildPreviewSnapshot = (bigCount = 1200): ShareSnapshotV1 => {
	const items = [...curated, ...buildBigGroup(bigCount)];
	return {
		schemaVersion: 1,
		title: "Vibe Search — Engineering & design reading",
		description:
			"A read-only snapshot demonstrating sources, media, tags, filters, and a 1200-tab group for virtualization.",
		createdAt: BASE,
		source: {
			kind: "folders",
			ids: ["f_news", "f_media", "f_research", "f_big"],
		},
		spaces: [
			{ id: SPACE_PUBLIC, name: "Public", slug: "public", sortOrder: 0 },
			{ id: SPACE_RESEARCH, name: "Research", slug: "research", sortOrder: 1 },
		],
		folders: [
			{
				id: "f_news",
				name: "News & threads",
				spaceId: SPACE_PUBLIC,
				parentId: null,
				type: "tab_group",
				sortOrder: 0,
			},
			{
				id: "f_media",
				name: "Media & inspiration",
				spaceId: SPACE_PUBLIC,
				parentId: null,
				type: "tab_group",
				sortOrder: 1,
			},
			{
				id: "f_big",
				name: "Everything (large collection)",
				spaceId: SPACE_PUBLIC,
				parentId: null,
				type: "tab_group",
				sortOrder: 2,
			},
			{
				id: "f_research",
				name: "Research",
				spaceId: SPACE_RESEARCH,
				parentId: null,
				type: "tab_group",
				sortOrder: 0,
			},
		],
		items,
		tags: [
			{ id: "t_ai", name: "AI" },
			{ id: "t_design", name: "design" },
			{ id: "t_must", name: "must-read" },
		],
		itemTags: [
			{ itemId: "i_ai_paper", tagId: "t_ai" },
			{ itemId: "i_ai_paper", tagId: "t_must" },
			{ itemId: "i_design", tagId: "t_design" },
			{ itemId: "i_design", tagId: "t_must" },
			{ itemId: "i_yt", tagId: "t_ai" },
		],
		warnings: [],
	};
};

import { Maximize2 } from "lucide-react";
import {
	memo,
	useCallback,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { toast } from "sonner";
import { Checkmark } from "#/components/icons/checkmark";
import { CopyIcon } from "#/components/icons/copy";
import { EyeOpen } from "#/components/icons/eye-open";
import { ImportIcon } from "#/components/icons/import";
import { OpenArrowIcon } from "#/components/icons/open-arrow";
import { Button } from "#/components/ui/button";
import type { ItemTagChip } from "#/lib/search/filter";
import {
	getYouTubeVideoIdFromUrl,
	normalizeIframeEmbedUrl,
} from "#/lib/share/media-embed";
import { appendOcrTextToTextContent } from "#/lib/share/ocr-text";
import type { SharedItem } from "#/lib/share/types";
import { cn } from "#/lib/utils";
import { ItemMediaPreview } from "./ItemMediaPreview";
import {
	type LightboxEntry,
	type LightboxMetadata,
	MediaLightboxModal,
} from "./MediaLightboxModal";
import { tagChipStyle, tagDotStyle } from "./tag-color";
import { WebsitePreview } from "./WebsitePreview";

type SpaceMarker = { id: string; name: string };

export const GridItem = memo(
	({
		item,
		spaces,
		tags = [],
		onCopy,
		saved = false,
	}: {
		item: SharedItem;
		spaces: SpaceMarker[];
		tags?: ItemTagChip[];
		onCopy: (item: SharedItem) => void;
		/** A save shared from the app: no "imported" badge, the day it was saved. */
		saved?: boolean;
	}) => {
		const textRef = useRef<HTMLParagraphElement>(null);
		const [isExpanded, setIsExpanded] = useState(false);
		const [isOverflowing, setIsOverflowing] = useState(false);
		const [heights, setHeights] = useState({ collapsed: 0, expanded: 0 });
		const [isPreviewOpen, setIsPreviewOpen] = useState(false);
		const [lightboxEntries, setLightboxEntries] = useState<LightboxEntry[]>([]);
		const [isLightboxOpen, setIsLightboxOpen] = useState(false);
		const [isCopied, setIsCopied] = useState(false);

		const description = useMemo(
			() => appendOcrTextToTextContent(item.textContent, item.ocrText),
			[item.textContent, item.ocrText],
		);

		const recomputeHeights = useCallback(() => {
			const el = textRef.current;
			if (!el) return;
			const computedStyles = window.getComputedStyle(el);
			const lineHeight = parseFloat(computedStyles.lineHeight || "0") || 0;
			const collapsed = lineHeight > 0 ? lineHeight * 5 : el.clientHeight;
			const expanded = el.scrollHeight;
			setHeights({ collapsed, expanded });
			setIsOverflowing(expanded - collapsed > 6);
		}, []);

		useLayoutEffect(() => {
			recomputeHeights();
		}, [description, recomputeHeights]);

		const handleOpenLightbox = useCallback(async (): Promise<boolean> => {
			const entries: LightboxEntry[] = [];
			const seen = new Set<string>();
			const isYouTube =
				item.source === "youtube" ||
				!!getYouTubeVideoIdFromUrl(item.url) ||
				(item.media || []).some((m) =>
					[m.embedUrl, m.originalUrl, m.pageUrl, m.thumbnailUrl]
						.filter(Boolean)
						.some((url) => !!url && !!getYouTubeVideoIdFromUrl(url)),
				);
			const add = (e: LightboxEntry) => {
				if (seen.has(e.src)) return;
				seen.add(e.src);
				entries.push(e);
			};
			for (const m of item.media || []) {
				let src: string | null = null;
				let embedType: LightboxEntry["embedType"];
				if (m.type === "video" && m.embedUrl) {
					src = normalizeIframeEmbedUrl(m.embedUrl);
					if (src) embedType = m.embedType || "iframe";
				}
				if (!src) src = m.s3Url || m.originalUrl;
				if (!src) continue;
				const isVertical = (() => {
					if (m.width && m.height && m.height > m.width) return true;
					if (item.source === "tiktok") return true;
					const checkUrls = [item.url, m.originalUrl, m.pageUrl].filter(
						Boolean,
					) as string[];
					for (const u of checkUrls) {
						const lower = u.toLowerCase();
						if (lower.includes("/shorts/")) return true;
						if (lower.includes("/reel/") || lower.includes("/reels/"))
							return true;
						if (lower.includes("tiktok.com")) return true;
					}
					return false;
				})();
				add({
					type: m.type,
					src,
					embedType,
					thumbnailSrc: m.thumbnailUrl,
					width: m.width,
					height: m.height,
					altText: m.altText,
					isGif: src.toLowerCase().endsWith(".gif"),
					isVertical,
				});
			}
			if (item.displayImageUrl && !seen.has(item.displayImageUrl)) {
				entries.push({
					type: "image",
					src: item.displayImageUrl,
					altText: "Legacy display image",
					isGif: item.displayImageUrl.toLowerCase().endsWith(".gif"),
				});
			}
			if (isYouTube) {
				entries.sort((a, b) => {
					const aEmbedVideo = a.type === "video" && a.embedType === "iframe";
					const bEmbedVideo = b.type === "video" && b.embedType === "iframe";
					if (aEmbedVideo === bEmbedVideo) return 0;
					return aEmbedVideo ? -1 : 1;
				});
			}
			if (entries.length > 0) {
				setLightboxEntries(entries);
				return true;
			}
			return false;
		}, [item]);

		const lightboxMetadata: LightboxMetadata | undefined = useMemo(() => {
			let hostname: string | undefined;
			try {
				hostname = new URL(item.url).hostname;
			} catch {
				hostname = item.url;
			}
			return {
				title: item.title,
				hostname,
				url: item.url,
				iconUrl: item.iconUrl,
				source: item.source,
				date: new Intl.DateTimeFormat(undefined, {
					day: "numeric",
					month: "short",
					year: "numeric",
				}).format(new Date(item.createdAt)),
			};
		}, [item]);

		const displayHeight = useMemo(() => {
			if (!heights.expanded) return undefined;
			const target = isExpanded ? heights.expanded : heights.collapsed;
			return `${Math.ceil(target + 8)}px`;
		}, [heights, isExpanded]);

		const toggleExpansion = () => {
			if (!isOverflowing) return;
			setIsExpanded((prev) => !prev);
		};

		const handleOpen = () => {
			window.open(item.url, "_blank", "noopener,noreferrer");
		};

		const handleCopy = async () => {
			try {
				await navigator.clipboard.writeText(item.url);
				setIsCopied(true);
				onCopy(item);
				window.setTimeout(() => setIsCopied(false), 5000);
				toast.success("Link copied.", { duration: 1800 });
			} catch (err) {
				console.error("Failed to copy URL:", err);
				toast.error("Couldn't copy the link.");
			}
		};

		void spaces;

		return (
			<>
				<div
					className={cn(
						"group/card w-full rounded-semi shadow-card relative transition-all duration-200 bg-platinum",
					)}
				>
					<div className="flex flex-col gap-1 p-3 rounded-semi overflow-hidden bg-background-neutral">
						<div
							className="relative group/media-preview rounded-sm-semi"
							onClick={async (e) => {
								e.stopPropagation();
								const opened = await handleOpenLightbox();
								if (opened) setIsLightboxOpen(true);
							}}
							role="button"
							tabIndex={0}
							onKeyDown={(event) => {
								if (event.key === "Enter" || event.key === " ") {
									event.preventDefault();
									void handleOpenLightbox().then((opened) => {
										if (opened) setIsLightboxOpen(true);
									});
								}
							}}
						>
							<ItemMediaPreview item={item} />
							{(item.media?.length || 0) > 0 || item.displayImageUrl ? (
								<button
									type="button"
									aria-label="Expand media"
									title="Expand"
									className={cn(
										"absolute top-2 right-2 z-10 w-7 h-7 rounded-full",
										"flex items-center justify-center",
										"bg-background-neutral/85 backdrop-blur-sm",
										"border border-border-neutral-faded/60",
										"text-foreground-secondary hover:text-foreground-primary hover:bg-background-neutral",
										"opacity-0 group-hover/media-preview:opacity-100",
										"transition-all duration-200 active:scale-[0.92] cursor-pointer",
									)}
								>
									<Maximize2 size={13} />
								</button>
							) : null}
							{(item.media?.length || 0) > 1 && (
								<span
									className={cn(
										"absolute bottom-2 right-2 z-10 px-2 py-0.5 rounded-full",
										"bg-background-neutral/90 backdrop-blur-sm",
										"text-[10px] font-medium text-foreground-secondary tabular-nums",
										"opacity-0 group-hover/media-preview:opacity-100 transition-opacity duration-200 pointer-events-none",
									)}
								>
									{item.media?.length} media
								</span>
							)}
						</div>
						<div className="flex flex-col gap-2">
							<div className="flex flex-col gap-1">
								<h3
									title={item.title}
									className={cn(
										// The hover actions float over the title's end on their own backing, so the title keeps its full width.
										"text-foreground-neutral text-2xl leading-7 font-medium font-serif italic break-words line-clamp-2",
									)}
								>
									{item.title}
								</h3>
								<div className="relative">
									<p
										ref={textRef}
										className="font-sans text-xs text-foreground-secondary leading-relaxed transition-[max-height] duration-500 ease-out overflow-hidden"
										style={{ maxHeight: displayHeight }}
									>
										{description}
									</p>
									{!isExpanded && isOverflowing && (
										<div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-b from-transparent via-background-neutral/60 to-background-neutral" />
									)}
								</div>
								{isOverflowing && (
									<button
										type="button"
										onClick={toggleExpansion}
										className="self-start flex items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] cursor-pointer text-foreground-neutral hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-foreground/40 transition-colors"
									>
										{isExpanded ? "Show less" : "Show more"}
										<span
											className={
												"inline-block h-[1px] w-6 transition-transform duration-500 ease-out " +
												(isExpanded ? "scale-x-50" : "scale-x-100") +
												" bg-current"
											}
										/>
									</button>
								)}
								<span className="text-xs text-foreground-secondary">
									<button
										type="button"
										className="flex flex-row items-center justify-between gap-1 text-left cursor-pointer hover:text-foreground hover:underline-offset-2 leading-none"
										onClick={handleOpen}
										title={item.url}
									>
										{item.iconUrl && (
											<img
												src={item.iconUrl}
												alt=""
												className="h-3 w-3 rounded-sm object-contain flex-shrink-0"
												onError={(e) => {
													e.currentTarget.style.display = "none";
												}}
											/>
										)}
										<div>
											{(() => {
												try {
													return new URL(item.url).hostname.replace(/^www\./, "");
												} catch {
													return item.url;
												}
											})()}
										</div>
									</button>
								</span>
							</div>

							<div className="flex flex-row items-center justify-between gap-2">
								<div className="flex min-w-0 flex-row items-center gap-2">
									{saved ? null : (
										<div className="flex shrink-0 flex-row gap-1 w-fit px-2 py-0.5 rounded-md font-sans text-xs items-center bg-tea-green whitespace-nowrap">
											<div>
												<ImportIcon size={16} />
											</div>
											<span className="text-foreground-secondary">imported</span>
										</div>
									)}

									<span className="truncate text-foreground-secondary font-sans font-medium text-xs">
										{saved ? "Saved " : ""}
										{new Intl.DateTimeFormat(undefined, {
											day: "numeric",
											month: "short",
											...(new Date(item.createdAt).getFullYear() !== new Date().getFullYear() ? { year: "numeric" as const } : {}),
										}).format(new Date(item.createdAt))}
										{saved ? null : (
											<>
												{", "}
												{new Intl.DateTimeFormat(undefined, {
													hour: "numeric",
													minute: "numeric",
												}).format(new Date(item.createdAt))}
											</>
										)}
									</span>
								</div>

								<div className="absolute right-3 top-3 z-20 flex flex-row gap-0.5 rounded-full border border-border-neutral-faded/60 bg-background-neutral/85 p-0.5 text-foreground-tertiary opacity-0 backdrop-blur-sm transition-opacity duration-200 group-hover/card:opacity-100 group-focus-within/card:opacity-100">
									<Button
										variant="ghost"
										className="size-5 p-1"
										aria-label={saved ? "Copy link" : "Copy URL"}
										onClick={handleCopy}
									>
										{isCopied ? (
											<Checkmark size={18} />
										) : (
											<CopyIcon size={18} />
										)}
									</Button>
									<Button
										variant="ghost"
										className="size-5 p-1"
										aria-label={saved ? "Preview" : "Preview tab"}
										onClick={() => setIsPreviewOpen(true)}
									>
										<EyeOpen size={18} />
									</Button>
									<Button
										variant="ghost"
										className="size-5 p-1"
										aria-label={saved ? "Open" : "Open tab"}
										onClick={handleOpen}
									>
										<OpenArrowIcon size={18} />
									</Button>
								</div>
							</div>
						</div>
					</div>
					{tags.length > 0 && (
						<div className="flex flex-row flex-wrap gap-1 rounded-semi px-2 py-1">
							{tags.map((tag) => (
								<div
									key={tag.name}
									style={tagChipStyle(tag.color)}
									className={cn(
										"flex w-fit items-center gap-1 rounded-md px-2 text-xs text-foreground-secondary transition-all",
										tag.color ? "border" : "bg-gray-10 hover:bg-gray-40",
									)}
								>
									<span
										className="size-1.5 shrink-0 rounded-full"
										style={tagDotStyle(tag.color)}
									/>
									{tag.name}
								</div>
							))}
						</div>
					)}
				</div>

				{isPreviewOpen && (
					<WebsitePreview
						url={item.url}
						title={item.title}
						open={isPreviewOpen}
						onOpenChange={setIsPreviewOpen}
						item={item}
					/>
				)}

				<MediaLightboxModal
					entries={lightboxEntries}
					metadata={lightboxMetadata}
					open={isLightboxOpen}
					onOpenChange={setIsLightboxOpen}
				/>
			</>
		);
	},
);

export default GridItem;

GridItem.displayName = "GridItem";

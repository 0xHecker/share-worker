import { useEffect, useRef, useState } from "react";
import {
	getExternalEmbedSandbox,
	normalizeIframeEmbedUrl,
} from "#/lib/share/media-embed";
import type { SharedItem, SharedMedia } from "#/lib/share/types";
import { cn } from "#/lib/utils";

type ResolvedMedia = {
	type: "image" | "video" | "audio";
	src: string;
	embedType?: "iframe";
	thumbnailSrc?: string;
	width?: number;
	height?: number;
	isVertical?: boolean;
	totalCount: number;
};

const isVerticalVideoSource = (
	item: SharedItem,
	media?: Partial<SharedMedia>,
): boolean => {
	if (media?.width && media?.height && media.height > media.width) return true;
	const source = item.source;
	if (source === "tiktok") return true;
	const checkUrls = [item.url, media?.originalUrl, media?.pageUrl].filter(
		Boolean,
	) as string[];
	for (const u of checkUrls) {
		const lower = u.toLowerCase();
		if (lower.includes("/shorts/")) return true;
		if (lower.includes("/reel/") || lower.includes("/reels/")) return true;
		if (lower.includes("tiktok.com")) return true;
	}
	return false;
};

const resolveMedia = (item: SharedItem): ResolvedMedia | null => {
	const mediaEntries = (item.media || []).filter(
		(entry) =>
			typeof entry?.embedUrl === "string" ||
			typeof entry?.s3Url === "string" ||
			typeof entry?.originalUrl === "string",
	);
	const totalCount =
		mediaEntries.length > 0
			? mediaEntries.length
			: item.displayImageUrl
				? 1
				: 0;

	const imageEntries = mediaEntries.filter((entry) => entry.type === "image");
	const candidate =
		imageEntries.find((entry) => entry.storageType === "s3") ||
		imageEntries[0] ||
		mediaEntries.find((entry) => entry.storageType === "s3") ||
		mediaEntries[0];

	if (candidate) {
		const isVertical = isVerticalVideoSource(item, candidate);
		const embedUrl =
			candidate.type === "video"
				? normalizeIframeEmbedUrl(candidate.embedUrl)
				: null;
		if (embedUrl) {
			return {
				type: "video",
				src: embedUrl,
				embedType: "iframe",
				thumbnailSrc: candidate.thumbnailUrl || item.displayImageUrl,
				width: candidate.width,
				height: candidate.height,
				isVertical,
				totalCount,
			};
		}
		const src = candidate.s3Url || candidate.originalUrl;
		if (src) {
			if (candidate.type === "video")
				return { type: "video", src, isVertical, totalCount };
			if (candidate.type === "audio") return { type: "audio", src, totalCount };
			return { type: "image", src, totalCount };
		}
	}

	if (item.displayImageUrl) {
		return {
			type: "image",
			src: item.displayImageUrl,
			totalCount: Math.max(1, totalCount),
		};
	}

	return null;
};

export const ItemMediaPreview = ({
	item,
	className,
}: {
	item: SharedItem;
	className?: string;
}) => {
	const [media, setMedia] = useState<ResolvedMedia | null>(null);
	const hostRef = useRef<HTMLDivElement | null>(null);
	const [isVisible, setIsVisible] = useState(false);
	const [isErrored, setIsErrored] = useState(false);

	const hasMedia = Boolean(
		item.displayImageUrl ||
			item.media?.some(
				(entry) => entry.embedUrl || entry.s3Url || entry.originalUrl,
			),
	);

	useEffect(() => {
		setIsVisible(false);
		setMedia(null);
		setIsErrored(false);
	}, [item.id]);

	useEffect(() => {
		if (!isVisible) return;
		const resolved = resolveMedia(item);
		setMedia(resolved);
	}, [isVisible, item]);

	useEffect(() => {
		if (!hasMedia || isVisible) return;
		const observer = new IntersectionObserver(
			(entries) => {
				for (const entry of entries) {
					if (entry.isIntersecting) {
						setIsVisible(true);
						observer.disconnect();
						break;
					}
				}
			},
			{ root: null, rootMargin: "320px 0px", threshold: 0.01 },
		);
		if (hostRef.current) observer.observe(hostRef.current);
		return () => observer.disconnect();
	}, [hasMedia, isVisible]);

	if (!hasMedia) return null;
	const extraCount = Math.max(0, (media?.totalCount ?? 1) - 1);

	// A picture that can't load is left out: a label saying "image" only looks broken.
	if (isErrored) return null;
	const shape = media ?? resolveMedia(item);
	if (!shape) return null;

	// Until the picture is near the screen, hold its place so the card doesn't grow when it arrives.
	const placeholder = (
		<div
			aria-hidden
			className="w-full rounded-sm-semi bg-background-page-secondary"
			style={{ aspectRatio: shape.width && shape.height ? `${shape.width} / ${shape.height}` : "16 / 10" }}
		/>
	);

	return (
		<div ref={hostRef} className={cn("w-full", className)}>
			{!isVisible || !media ? (
				placeholder
			) : media.type === "image" ? (
				<div className="relative">
					<img
						src={media.src}
						alt={item.title || "Imported media"}
						loading="lazy"
						decoding="async"
						className="w-full h-auto rounded-sm-semi object-contain"
						style={
							media.width && media.height
								? { aspectRatio: `${media.width} / ${media.height}` }
								: undefined
						}
						onError={() => setIsErrored(true)}
					/>
					{extraCount > 0 && (
						<span className="absolute right-2 bottom-2 rounded-full bg-background-neutral/90 px-2 py-0.5 text-[10px] font-medium text-foreground-secondary">
							+{extraCount}
						</span>
					)}
				</div>
			) : media.type === "video" ? (
				<div className="relative">
					{media.embedType === "iframe" ? (
						<iframe
							src={media.src}
							title={
								item.title
									? `Embedded preview for ${item.title}`
									: "Embedded media preview"
							}
							loading="lazy"
							allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
							allowFullScreen
							referrerPolicy="strict-origin-when-cross-origin"
							sandbox={getExternalEmbedSandbox(media.src, {
								allowPresentation: true,
								allowPopups: true,
							})}
							className={cn(
								"w-full rounded-sm-semi border border-border-neutral-faded bg-background-page-secondary",
								media.isVertical && "mx-auto max-w-[420px]",
							)}
							style={{
								aspectRatio:
									media.width && media.height
										? `${media.width} / ${media.height}`
										: media.isVertical
											? "9 / 16"
											: "16 / 9",
							}}
							onError={() => setIsErrored(true)}
							onClick={(e) => e.stopPropagation()}
							onPointerDown={(e) => e.stopPropagation()}
						/>
					) : (
						<video
							controls
							preload="none"
							playsInline
							className={cn(
								"w-full rounded-sm-semi border border-border-neutral-faded bg-background-page-secondary",
								media.isVertical && "mx-auto max-w-[420px]",
							)}
							style={{
								aspectRatio:
									media.width && media.height
										? `${media.width} / ${media.height}`
										: media.isVertical
											? "9 / 16"
											: "16 / 9",
							}}
							onError={() => setIsErrored(true)}
							onClick={(e) => e.stopPropagation()}
						>
							<source src={media.src} />
						</video>
					)}
					{extraCount > 0 && (
						<span className="absolute right-2 bottom-2 rounded-full bg-background-neutral/90 px-2 py-0.5 text-[10px] font-medium text-foreground-secondary">
							+{extraCount}
						</span>
					)}
				</div>
			) : (
				<div className="rounded-sm-semi border border-border-neutral-faded bg-background-page-secondary px-2 py-2">
					<audio
						controls
						preload="none"
						className="w-full"
						onError={() => setIsErrored(true)}
						onClick={(e) => e.stopPropagation()}
					>
						<source src={media.src} />
					</audio>
					{extraCount > 0 && (
						<div className="mt-1 text-[10px] font-medium text-foreground-secondary">
							+{extraCount} more media
						</div>
					)}
				</div>
			)}
		</div>
	);
};

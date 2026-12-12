import { memo, useMemo, useState } from "react";
import { toast } from "sonner";
import { Checkmark } from "#/components/icons/checkmark";
import { CopyIcon } from "#/components/icons/copy";
import { EyeOpen } from "#/components/icons/eye-open";
import { OpenArrowIcon } from "#/components/icons/open-arrow";
import { WebIcon } from "#/components/icons/web";
import type { ItemTagChip } from "#/lib/search/filter";
import type { SharedItem } from "#/lib/share/types";
import { cn } from "#/lib/utils";
import { tagChipStyle, tagDotStyle } from "./tag-color";
import { WebsitePreview } from "./WebsitePreview";

type SpaceMarker = { id: string; name: string };

export const FlatItem = memo(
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
		/** A save shared from the app, not a browser tab. */
		saved?: boolean;
	}) => {
		const [isCopied, setIsCopied] = useState(false);
		const [isPreviewOpen, setIsPreviewOpen] = useState(false);

		const moveSpaceOptions = useMemo(
			() => spaces.filter((space) => space.id !== item.spaceId),
			[item.spaceId, spaces],
		);
		void moveSpaceOptions;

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

		const handleOpen = () => {
			window.open(item.url, "_blank", "noopener,noreferrer");
		};

		const hasImagePreview = !!item.displayImageUrl;
		const primaryMediaType = item.media?.[0]?.type;
		const mediaCount =
			(item.media || []).length > 0
				? (item.media || []).length
				: hasImagePreview
					? 1
					: 0;
		const extraMediaCount = Math.max(0, mediaCount - 1);

		return (
			<>
				<div
					className={cn("group flex flex-row items-center gap-2 rounded-lg")}
				>
					<button
						type="button"
						aria-label="Favorite"
						tabIndex={-1}
						className="flex-shrink-0 w-5 h-5 flex items-center justify-center opacity-0 pointer-events-none"
					>
						<span aria-hidden="true" className="block h-3.5 w-3.5" />
					</button>

					<div className="flex flex-row gap-4 items-center rounded-lg flex-1 min-w-0">
						<div
							className={cn(
								hasImagePreview ? "w-8 h-8 rounded-md" : "w-5 h-5 rounded-sm",
								"flex-shrink-0 overflow-hidden",
							)}
						>
							{hasImagePreview ? (
								<div className="relative w-full h-full">
									<img
										src={item.displayImageUrl}
										alt={item.title}
										loading="lazy"
										decoding="async"
										className="w-full h-full object-cover rounded-md border border-border-neutral-faded"
										onError={(e) => {
											e.currentTarget.style.display = "none";
										}}
									/>
									{extraMediaCount > 0 && (
										<span className="absolute -right-1 -bottom-1 rounded-full bg-background-neutral/95 border border-border-neutral-faded px-1 text-[9px] font-medium text-foreground-secondary">
											+{extraMediaCount}
										</span>
									)}
								</div>
							) : item.iconUrl ? (
								<img
									src={item.iconUrl}
									alt={item.title}
									className="w-5 h-5 rounded-sm"
									onError={(e) => {
										e.currentTarget.style.display = "none";
									}}
								/>
							) : (
								<WebIcon className="w-5 h-5 rounded-sm text-foreground-icon" />
							)}
						</div>

						<div
							className="flex flex-row gap-2 cursor-pointer flex-1 min-w-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-neutral/70"
							role="button"
							tabIndex={0}
							aria-label={`Open ${item.title}`}
							onKeyDown={(event) => {
								if (event.key === "Enter" || event.key === " ") {
									event.preventDefault();
									handleOpen();
								}
							}}
							onClick={handleOpen}
						>
							<span className="text-foreground-secondary group-hover:text-foreground-neutral transition-colors duration-300 text-sm line-clamp-1">
								{item.title}
							</span>
							{!hasImagePreview && primaryMediaType && (
								<span className="px-1.5 py-0.5 rounded text-[10px] uppercase tracking-[0.08em] bg-gray-10 text-foreground-tertiary flex-shrink-0">
									{primaryMediaType}
									{extraMediaCount > 0 ? ` +${extraMediaCount}` : ""}
								</span>
							)}
							{tags.length > 0 && (
								<div className="flex flex-row gap-1 flex-shrink-0">
									{tags.slice(0, 3).map((tag) => (
										<span
											key={tag.name}
											style={tagChipStyle(tag.color)}
											className={cn(
												"inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-foreground-tertiary",
												tag.color ? "border" : "bg-gray-10",
											)}
										>
											<span
												className="size-1 shrink-0 rounded-full"
												style={tagDotStyle(tag.color)}
											/>
											{tag.name}
										</span>
									))}
								</div>
							)}
						</div>
					</div>

					<div className="flex flex-row gap-1 invisible group-hover:visible transition-opacity duration-300 opacity-0 group-hover:opacity-100 text-foreground-tertiary">
						<button
							type="button"
							onClick={handleCopy}
							className="cursor-pointer hover:text-foreground-secondary"
							aria-label={saved ? "Copy link" : "Copy tab URL"}
						>
							{isCopied ? (
								<Checkmark
									size={20}
									className="text-foreground-secondary animate-in fade-in-0 zoom-in-95"
								/>
							) : (
								<CopyIcon size={20} />
							)}
						</button>
						<button
							type="button"
							className="cursor-pointer hover:text-foreground-secondary transition-colors duration-300"
							aria-label="Preview"
							onClick={() => setIsPreviewOpen(true)}
						>
							<EyeOpen size={20} />
						</button>
						<button
							type="button"
							className="cursor-pointer hover:text-foreground-secondary transition-colors duration-300"
							aria-label={saved ? "Open" : "Open tab"}
							onClick={handleOpen}
						>
							<OpenArrowIcon size={20} />
						</button>
					</div>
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
			</>
		);
	},
);

import { useVirtualizer } from "@tanstack/react-virtual";
import { memo, useEffect, useRef, useState } from "react";
import { Masonry } from "react-plock";
import { toast } from "sonner";
import { Checkmark } from "#/components/icons/checkmark";
import { ChevronRight } from "#/components/icons/chevron-right";
import { CopyIcon } from "#/components/icons/copy";
import { DotIcon } from "#/components/icons/dot";
import { OpenArrowIcon } from "#/components/icons/open-arrow";
import { OpenInCurrent } from "#/components/icons/open-in-current";
import { OpenInWindow } from "#/components/icons/open-in-window";
import { Button } from "#/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu";
import type { ItemTagChip } from "#/lib/search/filter";
import type { SharedFolder, SharedItem } from "#/lib/share/types";
import { cn } from "#/lib/utils";
import { FlatItem } from "./FlatItem";
import { GridItem } from "./GridItem";

const LIST_VIRTUALIZE_THRESHOLD = 100;

const EMPTY_TAGS: ItemTagChip[] = [];

type SpaceMarker = { id: string; name: string };

interface TabGroupProps {
	folder: SharedFolder;
	items: SharedItem[];
	spaces: SpaceMarker[];
	viewMode: "list" | "grid";
	tagsByItemId: Map<string, ItemTagChip[]>;
	/** No header: no collapse, no tab count, no open-all (saves shared from the app). */
	plain?: boolean;
}

const TabGroupContent = ({
	folder,
	items,
	spaces,
	viewMode,
	tagsByItemId,
	plain = false,
}: TabGroupProps) => {
	const [isCollapsed, setIsCollapsed] = useState(false);
	// The masonry grid measures the window, so it draws nothing before the page runs its scripts.
	const [mounted, setMounted] = useState(false);
	useEffect(() => setMounted(true), []);
	const [isContentRendered, setIsContentRendered] = useState(!isCollapsed);
	const [copiedFolder, setCopiedFolder] = useState(false);
	const listRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		setIsCollapsed(false);
	}, [folder.id]);

	useEffect(() => {
		if (!isCollapsed) {
			setIsContentRendered(true);
			return;
		}
		const timer = window.setTimeout(() => setIsContentRendered(false), 320);
		return () => window.clearTimeout(timer);
	}, [isCollapsed]);

	const handleCopyFolderUrls = async () => {
		const urls = items.map((item) => item.url).join("\n");
		if (!urls.trim()) {
			toast.error("No URLs available to copy.");
			return;
		}
		try {
			await navigator.clipboard.writeText(urls);
			setCopiedFolder(true);
			window.setTimeout(() => setCopiedFolder(false), 5000);
			toast.success("Tab group URLs copied.");
		} catch (err) {
			console.error("Failed to copy URLs:", err);
			toast.error("Failed to copy tab group URLs.");
		}
	};

	// A web app can't drive Chrome's window/tab-group APIs like the extension, and
	// browsers block opening many tabs at once, so we best-effort the first batch.
	const OPEN_ALL_CAP = 12;
	const handleOpenAll = () => {
		const urls = items.map((item) => item.url).filter(Boolean);
		if (urls.length === 0) return;
		for (const url of urls.slice(0, OPEN_ALL_CAP)) {
			window.open(url, "_blank", "noopener,noreferrer");
		}
		if (urls.length > OPEN_ALL_CAP) {
			toast.message(
				`Opening the first ${OPEN_ALL_CAP} of ${urls.length} tabs — allow pop-ups for this site to open the rest.`,
			);
		} else {
			toast.message(
				`Opening ${urls.length} tab${urls.length === 1 ? "" : "s"} — allow pop-ups if your browser blocks them.`,
			);
		}
	};

	const handleOpenFirstHere = () => {
		const first = items[0]?.url;
		if (first) window.open(first, "_self");
	};

	const handleItemCopy = (item: SharedItem) => {
		void item;
	};

	const shouldVirtualize =
		viewMode === "list" && items.length > LIST_VIRTUALIZE_THRESHOLD;

	const virtualizer = useVirtualizer({
		count: shouldVirtualize ? items.length : 0,
		getScrollElement: () => listRef.current,
		estimateSize: () => 48,
		overscan: 8,
		enabled: shouldVirtualize,
	});

	return (
		<div
			className={cn(
				"group/tabgroup flex relative flex-col rounded-xl transition-shadow duration-200",
			)}
		>
			<div
				hidden={plain}
				className={cn(
					"flex flex-row items-center px-3 py-2 sm:px-4 transition-colors duration-300 border border-transparent rounded-semi",
					isCollapsed
						? "bg-background-page-secondary border-border-neutral-faded shadow-sm"
						: "",
				)}
			>
				<Button
					size="icon"
					variant="outline"
					className="h-6 w-6 rounded-semi"
					onClick={() => setIsCollapsed((prev) => !prev)}
					aria-label={isCollapsed ? "Expand" : "Collapse"}
				>
					<ChevronRight
						size={16}
						className={cn(
							"transition-all duration-300 text-foreground-tertiary hover:text-foreground-icon",
							!isCollapsed && "rotate-90",
						)}
					/>
				</Button>

				<span className="text-foreground-neutral font-semibold text-lg sm:text-xl max-w-[58%] sm:max-w-[50%] truncate ml-2 sm:ml-4">
					{folder.name.length > 40
						? `${folder.name.slice(0, 40)}…`
						: folder.name}
				</span>

				<div className="text-foreground-tertiary">
					<DotIcon size={20} />
				</div>

				<span className="text-foreground-secondary text-xs">
					{items.length} tabs
				</span>

				<div className="hidden text-foreground-tertiary sm:block">
					<DotIcon size={20} />
				</div>

				<span className="hidden text-foreground-secondary text-xs sm:inline">
					{items.length > 0
						? new Intl.DateTimeFormat(undefined, {
								day: "numeric",
								month: "short",
								year: "numeric",
							}).format(new Date(items[0].createdAt))
						: "—"}
				</span>

				<div className="flex flex-row gap-2 text-foreground-tertiary ml-auto sm:ml-4 shrink-0">
					<button
						type="button"
						onClick={handleCopyFolderUrls}
						className="cursor-pointer hover:text-foreground-secondary transition-all duration-300"
						aria-label="Copy all URLs"
						title="Copy all URLs"
					>
						{copiedFolder ? (
							<Checkmark
								size={22}
								className="text-foreground-secondary animate-in fade-in-0 zoom-in-95"
							/>
						) : (
							<CopyIcon size={22} />
						)}
					</button>
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<button
								type="button"
								className="cursor-pointer rounded-sm transition-colors duration-300 hover:text-foreground-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-neutral/70"
								aria-label="Open options"
								title="Open"
							>
								<OpenArrowIcon size={22} />
							</button>
						</DropdownMenuTrigger>
						<DropdownMenuContent
							align="end"
							sideOffset={8}
							className="min-w-[230px]"
						>
							<DropdownMenuItem onSelect={handleOpenAll}>
								<OpenInWindow />
								<span>Open all in new tabs</span>
							</DropdownMenuItem>
							<DropdownMenuItem onSelect={handleOpenFirstHere}>
								<OpenInCurrent />
								<span>Open first in this tab</span>
							</DropdownMenuItem>
							<DropdownMenuSeparator />
							<DropdownMenuItem onSelect={handleCopyFolderUrls}>
								<CopyIcon size={18} />
								<span>Copy all links</span>
							</DropdownMenuItem>
						</DropdownMenuContent>
					</DropdownMenu>
				</div>
			</div>

			<div
				className={cn(
					"grid transition-[grid-template-rows,opacity] ease-in-out duration-300",
					isCollapsed
						? "grid-rows-[0fr] opacity-0"
						: "grid-rows-[1fr] opacity-100",
				)}
			>
				<div className="overflow-hidden min-h-0">
					{isContentRendered && (
						<div className={plain ? "flex w-full flex-col gap-2" : "flex flex-col gap-2 bg-background-page-secondary w-full mx-auto rounded-semi shadow-sm shadow-foreground-muted/60 pt-2 px-4 pb-4"}>
							{items.length === 0 ? (
								<div className="mt-2 rounded-lg border border-dashed border-border-neutral/70 bg-background-neutral p-4 text-center text-sm text-foreground-secondary">
									No tabs saved in this group.
								</div>
							) : viewMode === "list" ? (
								shouldVirtualize ? (
									<div
										ref={listRef}
										className="flex flex-col gap-2 max-h-[640px] overflow-y-auto scrollbar-subtle pr-1"
									>
										<div
											style={{
												height: `${virtualizer.getTotalSize()}px`,
												position: "relative",
											}}
										>
											{virtualizer.getVirtualItems().map((virtualRow) => {
												const item = items[virtualRow.index];
												return (
													<div
														key={item.id}
														data-index={virtualRow.index}
														ref={virtualizer.measureElement}
														style={{
															position: "absolute",
															top: 0,
															left: 0,
															width: "100%",
															transform: `translateY(${virtualRow.start}px)`,
														}}
													>
														<FlatItem
															item={item}
															spaces={spaces}
															tags={tagsByItemId.get(item.id) ?? EMPTY_TAGS}
															onCopy={handleItemCopy}
															saved={plain}
														/>
													</div>
												);
											})}
										</div>
									</div>
								) : (
									<div className="flex flex-col gap-2">
										{items.map((item) => (
											<FlatItem
												key={item.id}
												item={item}
												spaces={spaces}
												tags={tagsByItemId.get(item.id) ?? EMPTY_TAGS}
												onCopy={handleItemCopy}
												saved={plain}
											/>
										))}
									</div>
								)
							) : !mounted ? (
								// Same columns and order as the masonry grid below, so nothing moves sideways when it takes over.
								<div className="grid grid-cols-1 items-start gap-4 min-[520px]:grid-cols-2 min-[768px]:grid-cols-3 min-[1024px]:grid-cols-4">
									{items.map((item) => (
										<GridItem
											key={item.id}
											item={item}
											spaces={spaces}
											tags={tagsByItemId.get(item.id) ?? EMPTY_TAGS}
											onCopy={handleItemCopy}
											saved={plain}
										/>
									))}
								</div>
							) : (
								<Masonry
									items={items}
									// One column on a phone: two cards side by side there break titles mid-word.
									config={{
										columns: [1, 2, 3, 4],
										gap: [16, 16, 16, 16],
										media: [520, 768, 1024, 1280],
									}}
									render={(item) => (
										<GridItem
											key={item.id}
											item={item}
											spaces={spaces}
											tags={tagsByItemId.get(item.id) ?? EMPTY_TAGS}
											onCopy={handleItemCopy}
											saved={plain}
										/>
									)}
								/>
							)}
						</div>
					)}
				</div>
			</div>
		</div>
	);
};

export const TabGroup = memo(
	({ folder, items, spaces, viewMode, tagsByItemId, plain }: TabGroupProps) => {
		return (
			<TabGroupContent
				folder={folder}
				items={items}
				spaces={spaces}
				viewMode={viewMode}
				tagsByItemId={tagsByItemId}
				plain={plain}
			/>
		);
	},
);

TabGroup.displayName = "TabGroup";

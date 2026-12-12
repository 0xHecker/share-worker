import { memo, type ReactNode, useEffect, useMemo, useState } from "react";
import { TooltipProvider } from "#/components/ui/tooltip";
import type { ItemTagChip } from "#/lib/search/filter";
import type { SharedFolder, SharedItem } from "#/lib/share/types";
import { cn } from "#/lib/utils";
import { groupItemsByFolder, sortFolders } from "./group-items-by-folder";
import { TabGroup } from "./TabGroup";
import { ViewToggle } from "./ViewToggle";

const VIEW_STORAGE_KEY = "vibe-share-view-mode";

type SpaceMarker = { id: string; name: string };

interface TabGroupsProps {
	folders: SharedFolder[];
	items: SharedItem[];
	spaces: SpaceMarker[];
	tagsByItemId: Map<string, ItemTagChip[]>;
	/** Saves shared from the app: one list, no tab-group header, closer to what is above it. */
	plain?: boolean;
	/** Saves only: the section title, on one line with the view switch. */
	heading?: ReactNode;
	/** Saves only: shown between the title and the cards, e.g. search. */
	toolbar?: ReactNode;
	/** Saves only: show the list/cards switch. Off for a single save. */
	arrangeable?: boolean;
}

const TabGroupsComponent = ({
	folders,
	items,
	spaces,
	tagsByItemId,
	plain = false,
	heading,
	toolbar,
	arrangeable = true,
}: TabGroupsProps) => {
	// Saves from the app read best as cards; tab shares keep their list. Each remembers its own choice.
	const storageKey = plain ? `${VIEW_STORAGE_KEY}:saves` : VIEW_STORAGE_KEY;
	const [viewMode, setViewMode] = useState<"list" | "grid">(() => {
		try {
			const stored = localStorage.getItem(storageKey);
			if (stored === "grid" || stored === "list") return stored;
		} catch {}
		return plain ? "grid" : "list";
	});

	useEffect(() => {
		try {
			localStorage.setItem(storageKey, viewMode);
		} catch {}
	}, [storageKey, viewMode]);

	const orderedFolders = useMemo(() => sortFolders(folders), [folders]);

	const itemsByFolder = useMemo(
		() => groupItemsByFolder(orderedFolders, items),
		[orderedFolders, items],
	);

	return (
		<TooltipProvider>
			<div className={cn("w-full h-fit mx-auto", plain ? "mt-6 max-w-5xl pb-4" : "mt-6 max-w-[1090px] pb-14 sm:mt-14")}>
				{plain ? (
					<div className="mb-3 flex min-h-8 items-center justify-between gap-3">
						<h2 className="text-[0.69rem] font-bold uppercase tracking-[0.16em] text-foreground-secondary">{heading}</h2>
						{arrangeable ? <ViewToggle view={viewMode} onViewChange={setViewMode} /> : null}
					</div>
				) : (
					<div className="flex justify-end mb-4 px-4">
						<ViewToggle view={viewMode} onViewChange={setViewMode} />
					</div>
				)}
				{toolbar}

				<div className="flex flex-col gap-4">
					{orderedFolders.map((folder) => {
						const folderItems = itemsByFolder.get(folder.id) || [];
						return (
							<TabGroup
								key={folder.id}
								folder={folder}
								items={folderItems}
								spaces={spaces}
								viewMode={viewMode}
								tagsByItemId={tagsByItemId}
								plain={plain}
							/>
						);
					})}
				</div>
			</div>
		</TooltipProvider>
	);
};

export const TabGroups = memo(TabGroupsComponent);
TabGroups.displayName = "TabGroups";

import { memo, useEffect, useMemo, useState } from "react";
import { TooltipProvider } from "#/components/ui/tooltip";
import type { ItemTagChip } from "#/lib/search/filter";
import type { SharedFolder, SharedItem } from "#/lib/share/types";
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
}

const TabGroupsComponent = ({
	folders,
	items,
	spaces,
	tagsByItemId,
}: TabGroupsProps) => {
	const [viewMode, setViewMode] = useState<"list" | "grid">(() => {
		try {
			const stored = localStorage.getItem(VIEW_STORAGE_KEY);
			if (stored === "grid" || stored === "list") return stored;
		} catch {}
		return "list";
	});

	useEffect(() => {
		try {
			localStorage.setItem(VIEW_STORAGE_KEY, viewMode);
		} catch {}
	}, [viewMode]);

	const orderedFolders = useMemo(() => sortFolders(folders), [folders]);

	const itemsByFolder = useMemo(
		() => groupItemsByFolder(orderedFolders, items),
		[orderedFolders, items],
	);

	return (
		<TooltipProvider>
			<div className="w-full h-fit max-w-[1090px] mx-auto mt-6 sm:mt-14 pb-14">
				<div className="flex justify-end mb-4 px-4">
					<ViewToggle view={viewMode} onViewChange={setViewMode} />
				</div>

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

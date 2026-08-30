import { ChevronDown, ChevronRight, Globe2, Shield } from "lucide-react";
import React from "react";
import { Tabs } from "#/components/icons/tabs";
import {
	buildFolderChildren,
	sortSidebarFolders,
	sortSpaces,
} from "#/components/TabGroups/group-items-by-folder";
import SidePanel from "#/components/ui/SidePanel";
import type { SharedFolder, SharedItem, SharedSpace } from "#/lib/share/types";
import { cn } from "#/lib/utils";

const FOLDER_DRAG_MIME = "application/x-vibesearch-tab-group";
void FOLDER_DRAG_MIME;

const NESTED_FOLDER_INDENT_PX = 18;

type SidebarProps = {
	spaces: SharedSpace[];
	folders: SharedFolder[];
	items: SharedItem[];
	activeSpaceId: string;
	selectedFolderId: string | "all";
	onSelectSpace: (spaceId: string) => void;
	onSelectFolder: (folderId: string | "all") => void;
	onToggleFolderCollapse: (folderId: string) => void;
	collapsedFolderIds: Set<string>;
};

export const Sidebar = React.memo(function Sidebar({
	spaces,
	folders,
	items,
	activeSpaceId,
	selectedFolderId,
	onSelectSpace,
	onSelectFolder,
	onToggleFolderCollapse,
	collapsedFolderIds,
}: SidebarProps) {
	const sortedSpaces = React.useMemo(() => sortSpaces(spaces), [spaces]);

	const scopedFolders = React.useMemo(() => {
		const activeSpaceIds = new Set([activeSpaceId]);
		return sortSidebarFolders(
			folders.filter((f) => activeSpaceIds.has(f.spaceId)),
		);
	}, [activeSpaceId, folders]);

	const folderChildren = React.useMemo(
		() => buildFolderChildren(scopedFolders),
		[scopedFolders],
	);

	const folderCounts = React.useMemo(() => {
		const map = new Map<string, number>();
		for (const item of items) {
			map.set(item.folderId, (map.get(item.folderId) ?? 0) + 1);
		}
		return map;
	}, [items]);

	const spaceItemCounts = React.useMemo(() => {
		const folderToSpace = new Map<string, string>();
		for (const folder of folders) folderToSpace.set(folder.id, folder.spaceId);
		const map = new Map<string, number>();
		for (const item of items) {
			const sid = folderToSpace.get(item.folderId);
			if (!sid) continue;
			map.set(sid, (map.get(sid) ?? 0) + 1);
		}
		return map;
	}, [items, folders]);

	const renderFolderRow = React.useCallback(
		(folder: SharedFolder, depth: number): React.ReactNode => {
			const isActive = selectedFolderId === folder.id;
			const children = folderChildren.get(folder.id) || [];
			const hasChildren = children.length > 0;
			const isCollapsed = collapsedFolderIds.has(folder.id);
			const count = folderCounts.get(folder.id) ?? 0;

			return (
				<div key={folder.id} className="space-y-0.5">
					<div
						onClick={() => onSelectFolder(folder.id)}
						tabIndex={0}
						onKeyDown={(event) => {
							if (event.key === "Enter" || event.key === " ") {
								event.preventDefault();
								onSelectFolder(folder.id);
							}
						}}
						role="treeitem"
						aria-current={isActive ? "page" : undefined}
						aria-expanded={hasChildren ? !isCollapsed : undefined}
						aria-level={depth + 1}
						className={cn(
							"group/folder-row focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-neutral/70 relative flex min-h-9 w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left text-sm transition-[background-color,color,box-shadow] duration-150 ease-out cursor-pointer select-none",
							isActive
								? "bg-background-neutral text-foreground-neutral shadow-[0_0_0_1px_rgba(0,0,0,0.05),0_3px_8px_-3px_rgba(0,0,0,0.12)]"
								: "text-foreground-secondary hover:bg-background-neutral/60",
						)}
						style={{ paddingLeft: 8 + depth * NESTED_FOLDER_INDENT_PX }}
					>
						{hasChildren ? (
							<button
								type="button"
								aria-label={
									isCollapsed
										? `Expand ${folder.name}`
										: `Collapse ${folder.name}`
								}
								onClick={(e) => {
									e.stopPropagation();
									onToggleFolderCollapse(folder.id);
								}}
								className="grid size-5 shrink-0 place-items-center rounded text-foreground-icon hover:text-foreground-neutral"
							>
								{isCollapsed ? (
									<ChevronRight size={13} />
								) : (
									<ChevronDown size={13} />
								)}
							</button>
						) : (
							<span className="w-5 shrink-0" />
						)}

						<Tabs fillColor="#6B95E5" size={16} />

						<span className="min-w-0 flex-1 truncate font-semibold">
							{folder.name}
						</span>

						{count > 0 && (
							<span className="ml-auto shrink-0 text-[10px] text-foreground-tertiary tabular-nums">
								{count}
							</span>
						)}
					</div>

					{!isCollapsed && hasChildren && depth < 6 && (
						<div className="space-y-0.5">
							{children.map((child) => renderFolderRow(child, depth + 1))}
						</div>
					)}
				</div>
			);
		},
		[
			collapsedFolderIds,
			folderChildren,
			folderCounts,
			onSelectFolder,
			onToggleFolderCollapse,
			selectedFolderId,
		],
	);

	const rootFolders = folderChildren.get(null) || [];

	return (
		<SidePanel className="rounded-xl shadow-sm shadow-foreground-muted/60">
			<div className="flex h-full w-full flex-col gap-2 overflow-y-auto p-2 scrollbar-subtle">
				<div className="px-1 pt-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-foreground-tertiary">
					Shared by
				</div>
				<p className="px-1 text-xs text-foreground-secondary">
					Read-only snapshot of someone&apos;s Vibe Search collection.
				</p>

				<div className="mt-1 border-t border-border-neutral-faded/70" />

				<div className="px-1 pt-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-foreground-tertiary">
					Spaces
				</div>
				{sortedSpaces.map((space) => (
					<div
						key={space.id}
						onClick={() => onSelectSpace(space.id)}
						tabIndex={0}
						onKeyDown={(event) => {
							if (event.key === "Enter" || event.key === " ") {
								event.preventDefault();
								onSelectSpace(space.id);
							}
						}}
						role="treeitem"
						aria-current={activeSpaceId === space.id ? "page" : undefined}
						className={cn(
							"group/space-row focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-neutral/70 relative flex min-h-9 w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left text-sm transition-[background-color,color,box-shadow] duration-150 ease-out cursor-pointer",
							activeSpaceId === space.id
								? "bg-background-neutral text-foreground-neutral shadow-[0_0_0_1px_rgba(0,0,0,0.05),0_3px_8px_-3px_rgba(0,0,0,0.12)]"
								: "text-foreground-secondary hover:bg-background-neutral/60",
						)}
					>
						<Shield
							size={14}
							className={cn(
								"shrink-0",
								false ? "text-accent opacity-60" : "text-foreground-icon",
							)}
						/>
						<span className="min-w-0 flex-1 truncate font-semibold">
							{space.name}
						</span>
						{spaceItemCounts.has(space.id) && (
							<span className="ml-auto shrink-0 text-[10px] text-foreground-tertiary tabular-nums">
								{spaceItemCounts.get(space.id)}
							</span>
						)}
					</div>
				))}
				{sortedSpaces.length === 0 && (
					<p className="px-2 py-2 text-[11px] text-foreground-tertiary">
						No spaces shipped in this snapshot.
					</p>
				)}

				<div className="mt-1 border-t border-border-neutral-faded/70" />

				<div className="px-1 pt-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-foreground-tertiary">
					Tab groups
				</div>

				<div>
					<button
						type="button"
						onClick={() => onSelectFolder("all")}
						className={cn(
							"flex min-h-9 w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition-[background-color,color,box-shadow] duration-150 ease-out cursor-pointer",
							selectedFolderId === "all"
								? "bg-background-neutral text-foreground-neutral shadow-[0_0_0_1px_rgba(0,0,0,0.05),0_3px_8px_-3px_rgba(0,0,0,0.12)]"
								: "text-foreground-secondary hover:bg-background-neutral/60",
						)}
					>
						<Tabs fillColor="#6B95E5" size={16} />
						<span className="text-sm font-semibold">All tab groups</span>
						<span className="ml-auto shrink-0 text-[10px] text-foreground-tertiary tabular-nums">
							{items.length}
						</span>
					</button>

					{rootFolders.length === 0 ? (
						<p className="px-2 py-2 text-[11px] text-foreground-tertiary">
							No tab groups in this space.
						</p>
					) : (
						<div className="space-y-0.5">
							{rootFolders.map((folder) => renderFolderRow(folder, 0))}
						</div>
					)}
				</div>
			</div>
		</SidePanel>
	);
});

Sidebar.displayName = "Sidebar";
void Globe2;

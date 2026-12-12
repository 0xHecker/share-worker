import { Chrome, DownloadCloud, Loader2 } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { Toaster, toast } from "sonner";
import { SearchQueryBar } from "#/components/Search/SearchQueryBar";
import { presentationMeta, SharedSubject } from "#/components/SharedSubject";
import { Sidebar } from "#/components/Sidebar/Sidebar";
import { TabGroups } from "#/components/TabGroups/TabGroups";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import type { QueryAnalysis } from "#/lib/search/contracts";
import {
	buildCatalogs,
	buildItemTagChips,
	buildItemTagNames,
	filterSharedItems,
} from "#/lib/search/filter";
import { buildSearchIndex } from "#/lib/search/fuzzy";
import type { ShareSnapshotV1 } from "#/lib/share/types";

// TODO: swap for the real Chrome Web Store listing once the extension ships.
const CHROME_WEBSTORE_URL =
	"https://chromewebstore.google.com/detail/vibe-search/placeholder-extension-id";

interface ShareViewProps {
	snapshot: ShareSnapshotV1;
	title: string;
	description?: string;
	createdAt: number;
	/** Ways into the app, shown in the header of saves shared from Vibesearch. */
	actions?: ReactNode;
	/** Shown under the saves, e.g. reporting. */
	footer?: ReactNode;
}

/** Saves shared from the app come without folders; they show as one group. */
const SAVES_GROUP = "__saves__";

function asOneGroup(snapshot: ShareSnapshotV1): ShareSnapshotV1 {
	if (snapshot.folders.length > 0) return snapshot;
	const count = snapshot.items.length;
	// A save may come without dates; the cards print them, so lend it the share's.
	const dated = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : snapshot.createdAt);
	return {
		...snapshot,
		folders: [
			{
				id: SAVES_GROUP,
				name: count === 1 ? "1 save" : `${count} saves`,
				spaceId: snapshot.spaces[0]?.id ?? SAVES_GROUP,
				parentId: null,
				type: "folder",
				sortOrder: 0,
			},
		],
		items: snapshot.items.map((item) => ({
			...item,
			folderId: SAVES_GROUP,
			createdAt: dated(item.createdAt),
			updatedAt: dated(item.updatedAt ?? item.createdAt),
		})),
	};
}

/** The title over the saves: what they are to the thing above them. */
function savesHeading(presentation: ShareSnapshotV1["presentation"], count: number): string {
	if (presentation?.kind === "recipe") return count === 1 ? "Where it's from" : "Where it's from · " + count + " saves";
	if (presentation?.kind === "places") {
		const them = presentation.spots.length === 1 ? "it" : "them";
		return count === 1 ? "The save behind " + them : `The ${count} saves behind ${them}`;
	}
	return count === 1 ? "1 save" : `${count} saves`;
}

export const ShareView = ({
	snapshot: shared,
	title,
	description,
	createdAt,
	actions,
	footer,
}: ShareViewProps) => {
	// Saves shared from the app have no folders, no tab groups and no extension
	// import: one group of saves, the sharer's name, and the way into the app.
	const savesOnly = shared.folders.length === 0;
	const snapshot = useMemo(() => asOneGroup(shared), [shared]);
	// A place, a recipe or a collection from the app: shown first, its saves underneath.
	const presentation = savesOnly ? shared.presentation : undefined;
	const [analysis, setAnalysis] = useState<QueryAnalysis | null>(null);
	const [searchResetKey, setSearchResetKey] = useState(0);
	const [activeSpaceId, setActiveSpaceId] = useState(
		() => snapshot.spaces[0]?.id ?? "__all__",
	);
	const [selectedFolderId, setSelectedFolderId] = useState<string | "all">(
		"all",
	);
	const [collapsedFolderIds, setCollapsedFolderIds] = useState<Set<string>>(
		new Set(),
	);
	const [isSidebarOpen, setIsSidebarOpen] = useState(false);
	const [extensionPresent, setExtensionPresent] = useState(false);
	const [importing, setImporting] = useState(false);

	// Suggestion catalogs + tag lookup are derived once from the snapshot.
	const catalogs = useMemo(() => buildCatalogs(snapshot), [snapshot]);
	const itemTagNames = useMemo(() => buildItemTagNames(snapshot), [snapshot]);
	const itemTagChips = useMemo(() => buildItemTagChips(snapshot), [snapshot]);

	const isAllSpaces = activeSpaceId === "__all__";

	const foldersInScope = useMemo(() => {
		if (isAllSpaces) return snapshot.folders;
		return snapshot.folders.filter(
			(folder) => folder.spaceId === activeSpaceId,
		);
	}, [isAllSpaces, snapshot.folders, activeSpaceId]);

	const itemsInScope = useMemo(() => {
		const folderIds = new Set(foldersInScope.map((f) => f.id));
		return snapshot.items.filter((item) => folderIds.has(item.folderId));
	}, [foldersInScope, snapshot.items]);

	// Quick-filter tokens that actually exist in the current scope.
	const availableFilterTokens = useMemo(() => {
		const tokens = new Set<string>();
		for (const item of itemsInScope) {
			tokens.add(`source:${item.source}`);
			if (
				item.displayImageUrl ||
				(item.media || []).some((m) => m.type === "image")
			) {
				tokens.add("has:image");
			}
		}
		return Array.from(tokens);
	}, [itemsInScope]);

	const searchIndex = useMemo(
		() => buildSearchIndex(itemsInScope, itemTagNames),
		[itemsInScope, itemTagNames],
	);

	const filteredItems = useMemo(() => {
		if (!analysis) return itemsInScope;
		return filterSharedItems(itemsInScope, analysis, itemTagNames, searchIndex);
	}, [analysis, itemsInScope, itemTagNames, searchIndex]);

	const visibleFolders = useMemo(() => {
		const filteredItemFolderIds = new Set(
			filteredItems.map((item) => item.folderId),
		);
		if (selectedFolderId === "all") {
			return foldersInScope.filter((folder) =>
				filteredItemFolderIds.has(folder.id),
			);
		}
		return foldersInScope.filter((folder) => folder.id === selectedFolderId);
	}, [selectedFolderId, foldersInScope, filteredItems]);

	const handleSelectFolder = useCallback((folderId: string | "all") => {
		setSelectedFolderId(folderId);
		setIsSidebarOpen(false);
	}, []);

	const handleToggleFolderCollapse = useCallback((folderId: string) => {
		setCollapsedFolderIds((prev) => {
			const next = new Set(prev);
			if (next.has(folderId)) next.delete(folderId);
			else next.add(folderId);
			return next;
		});
	}, []);

	const clearAll = useCallback(() => {
		setAnalysis(null);
		setSelectedFolderId("all");
		setSearchResetKey((k) => k + 1);
	}, []);

	// Detect the installed extension (its bridge content script announces itself)
	// and surface the one-click-import result it posts back.
	useEffect(() => {
		const onMessage = (event: MessageEvent) => {
			if (event.source !== window) return;
			const data = event.data as {
				source?: string;
				type?: string;
				ok?: boolean;
				error?: string;
			} | null;
			if (!data || data.source !== "vibesearch-extension") return;
			if (data.type === "EXTENSION_PRESENT") {
				setExtensionPresent(true);
			} else if (data.type === "IMPORT_RESULT") {
				setImporting(false);
				if (data.ok) {
					toast.success(
						"Imported into Vibe Search — open the extension to find it.",
					);
				} else {
					toast.error(
						data.error || "Import failed. Open the extension and try again.",
					);
				}
			}
		};
		window.addEventListener("message", onMessage);
		// Nudge the (possibly already-injected) content script to announce itself.
		window.postMessage(
			{ source: "vibesearch-share-page", type: "PING" },
			window.location.origin,
		);
		return () => window.removeEventListener("message", onMessage);
	}, []);

	const handleImportToExtension = useCallback(() => {
		if (!extensionPresent) {
			window.open(CHROME_WEBSTORE_URL, "_blank", "noopener,noreferrer");
			toast.message(
				"Install the Vibe Search extension, then click Import again.",
			);
			return;
		}
		setImporting(true);
		window.postMessage(
			{ source: "vibesearch-share-page", type: "IMPORT_SHARE" },
			window.location.origin,
		);
		// Safety: clear the spinner if the extension never responds.
		window.setTimeout(() => setImporting(false), 15000);
	}, [extensionPresent]);

	const hasActiveQuery =
		!!analysis &&
		(analysis.pills.length > 0 || analysis.freeText.trim().length > 0);

	const matchedItemsCount = filteredItems.length;
	const snapshotItemCount = snapshot.items.length;
	const snapshotFolderCount = snapshot.folders.length;

	const showEmptyState =
		matchedItemsCount === 0 && (hasActiveQuery || selectedFolderId !== "all");
	// A handful of saves reads at a glance; search starts to help past that.
	const searchable = !savesOnly || snapshotItemCount >= 8;

	return (
		<div className="flex min-h-screen w-full bg-background-page">
			{/* Mobile sidebar scrim */}
			{isSidebarOpen && (
				<button
					type="button"
					aria-label="Close menu"
					onClick={() => setIsSidebarOpen(false)}
					className="fixed inset-0 z-40 bg-background-inverse/40 backdrop-blur-[2px] md:hidden"
				/>
			)}

			{/* Sidebar: static column on md+, slide-in drawer on mobile */}
			<div
				hidden={savesOnly}
				className={cnSidebar(isSidebarOpen)}
				aria-hidden={!isSidebarOpen ? undefined : undefined}
			>
				<Sidebar
					spaces={snapshot.spaces}
					folders={snapshot.folders}
					items={snapshot.items}
					activeSpaceId={activeSpaceId}
					selectedFolderId={selectedFolderId}
					onSelectSpace={(spaceId) => {
						setActiveSpaceId(spaceId);
						setSelectedFolderId("all");
						setIsSidebarOpen(false);
					}}
					onSelectFolder={handleSelectFolder}
					onToggleFolderCollapse={handleToggleFolderCollapse}
					collapsedFolderIds={collapsedFolderIds}
				/>
			</div>

			<main className="flex min-w-0 flex-1 flex-col gap-2 overflow-x-hidden px-3 pb-12 sm:px-4">
				<header className="mx-auto mt-5 w-full max-w-5xl sm:mt-6">
					<div className="flex items-start gap-3">
						<button
							type="button"
							aria-label="Open menu"
							hidden={savesOnly}
							onClick={() => setIsSidebarOpen(true)}
							className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl border border-border-neutral-faded bg-background-neutral text-foreground-secondary shadow-sm md:hidden"
						>
							<span className="flex flex-col gap-[3px]">
								<span className="block h-0.5 w-4 rounded-full bg-current" />
								<span className="block h-0.5 w-4 rounded-full bg-current" />
								<span className="block h-0.5 w-4 rounded-full bg-current" />
							</span>
						</button>
						<div className="min-w-0 flex-1">
							<p className="island-kicker mb-1.5 text-foreground-secondary">
								{savesOnly
									? snapshot.sharedBy
										? `Shared by ${snapshot.sharedBy.name}`
										: "Shared on Vibesearch"
									: "Vibe Search · Shared snapshot"}
							</p>
							<h1 className="display-title text-2xl font-semibold text-foreground-neutral sm:text-3xl break-words">
								{snapshot.title || title}
							</h1>
						</div>
						{savesOnly ? (
							// Beside the title from a tablet up; under the date on a phone.
							<div className="hidden shrink-0 sm:block">{actions}</div>
						) : (
						<div className="mt-0.5 flex shrink-0 items-center gap-2">
							<Button
								type="button"
								variant="outline"
								size="sm"
								className="gap-1.5"
								onClick={handleImportToExtension}
								disabled={importing}
								title="Import these tabs into your Vibe Search extension"
							>
								{importing ? (
									<Loader2 size={15} className="animate-spin" />
								) : (
									<DownloadCloud size={15} />
								)}
								<span className="hidden sm:inline">
									{importing ? "Importing…" : "Import to Vibe Search"}
								</span>
							</Button>
							{!extensionPresent && (
								<a
									href={CHROME_WEBSTORE_URL}
									target="_blank"
									rel="noopener noreferrer"
									className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-border-neutral-faded bg-background-neutral px-3 text-sm font-medium text-foreground-neutral no-underline transition-colors hover:bg-background-page-secondary"
									title="Get the Vibe Search extension from the Chrome Web Store"
								>
									<Chrome size={15} />
									<span className="hidden sm:inline">Install extension</span>
								</a>
							)}
						</div>
						)}
					</div>
					{(description || (presentation?.kind === "collection" && presentation.note)) && (
						<p className="mt-2 max-w-2xl text-sm leading-relaxed text-foreground-secondary">
							{description || (presentation?.kind === "collection" ? presentation.note : "")}
						</p>
					)}
					<p className="mt-2 text-xs text-foreground-secondary">
						{snapshot.sharedBy && !savesOnly ? `Shared by ${snapshot.sharedBy.name} on ` : "Shared "}
						{new Intl.DateTimeFormat(undefined, {
							dateStyle: "medium",
						}).format(new Date(createdAt))}{" "}
						{presentation
							? `· ${presentationMeta(presentation, snapshotItemCount)}`
							: savesOnly
								? null
								: `· ${snapshotItemCount} tabs · ${snapshotFolderCount} tab groups`}
					</p>
					{savesOnly && actions ? <div className="mt-4 sm:hidden">{actions}</div> : null}
				</header>

				{presentation && presentation.kind !== "collection" ? (
					<div className="mt-3">
						<SharedSubject presentation={presentation} />
					</div>
				) : null}

				{savesOnly ? (
					<>
						<TabGroups
							folders={visibleFolders}
							items={filteredItems}
							spaces={snapshot.spaces}
							tagsByItemId={itemTagChips}
							plain
							arrangeable={snapshotItemCount > 1}
							heading={savesHeading(presentation, snapshotItemCount)}
							toolbar={
								searchable ? (
									<div className="mb-4 flex flex-col gap-2">
										<SearchQueryBar
											key={searchResetKey}
											catalogs={catalogs}
											availableFilters={availableFilterTokens}
											placeholder="Search these saves"
											compact
											onAnalysisChange={setAnalysis}
											onSubmit={(_value, nextAnalysis) => setAnalysis(nextAnalysis)}
										/>
										{hasActiveQuery && matchedItemsCount > 0 ? (
											<p className="text-xs text-foreground-secondary" aria-live="polite">
												{matchedItemsCount} of {snapshotItemCount} saves
											</p>
										) : null}
									</div>
								) : null
							}
						/>
						{showEmptyState ? (
							<div className="mx-auto w-full max-w-5xl rounded-semi border border-dashed border-border-neutral-faded px-6 py-10 text-center">
								<p className="text-sm font-semibold text-foreground-neutral">No saves match</p>
								<p className="mt-1 text-sm text-foreground-secondary">Try other words.</p>
								<Button type="button" variant="outline" size="sm" className="mt-4" onClick={clearAll}>
									Clear search
								</Button>
							</div>
						) : null}
					</>
				) : (
					<>
						<div className="mx-auto mt-1 w-full max-w-5xl">
							<SearchQueryBar
								key={searchResetKey}
								catalogs={catalogs}
								availableFilters={availableFilterTokens}
								placeholder="Search this share…"
								onAnalysisChange={setAnalysis}
								onSubmit={(_value, nextAnalysis) => setAnalysis(nextAnalysis)}
							/>
						</div>

						<div className="mx-auto mt-4 mb-1 flex w-full max-w-5xl items-center justify-between gap-3 px-1 text-xs text-foreground-secondary">
							<span className="truncate">
								{matchedItemsCount === 0
									? "No matching tabs"
									: `${matchedItemsCount} tab${matchedItemsCount === 1 ? "" : "s"}`}
								{selectedFolderId !== "all" && " · filtered to selected tab group"}
							</span>
							{(hasActiveQuery || selectedFolderId !== "all") && (
								<Button
									type="button"
									variant="outline"
									size="sm"
									className="h-7 shrink-0 px-2 text-xs"
									onClick={clearAll}
								>
									Clear
								</Button>
							)}
						</div>

						{showEmptyState ? (
							<div className="mx-auto mt-6 w-full max-w-5xl rounded-xl border border-border-neutral-faded bg-background-page-secondary/80 px-6 py-8 text-center">
								<p className="text-base font-semibold text-foreground-neutral">
									No matching results
								</p>
								<p className="mt-1 text-sm text-foreground-secondary">
									Try a broader query, switch scope, or remove a few filters.
								</p>
								<div className="mt-4 flex justify-center">
									<Button
										type="button"
										variant="outline"
										size="sm"
										onClick={clearAll}
									>
										Clear query
									</Button>
								</div>
							</div>
						) : (
							<TabGroups
								folders={visibleFolders}
								items={filteredItems}
								spaces={snapshot.spaces}
								tagsByItemId={itemTagChips}
							/>
						)}
					</>
				)}
				{footer}
				{savesOnly ? (
					<footer className="mx-auto mt-6 flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-foreground-secondary">
						<span>Shared with Vibesearch. Save anything and find it again by what you remember.</span>
						<a
							href="https://vibesearch.app"
							className="font-medium text-foreground-neutral underline decoration-border-neutral underline-offset-4 hover:decoration-foreground-neutral"
						>
							Get Vibesearch
						</a>
					</footer>
				) : null}
			</main>

			{snapshot.warnings && snapshot.warnings.length > 0 && (
				<Dialog defaultOpen>
					<DialogContent className="max-w-md">
						<DialogHeader>
							<DialogTitle>Some media could not be shared</DialogTitle>
							<DialogDescription>
								The owner&apos;s local media could not be uploaded before this
								share was created.
							</DialogDescription>
						</DialogHeader>
						<ul className="space-y-1 text-sm text-foreground-secondary">
							{snapshot.warnings.map((warning) => (
								<li key={warning.itemId}>
									Item <code>{warning.itemId}</code>: {warning.detail}
								</li>
							))}
						</ul>
					</DialogContent>
				</Dialog>
			)}

			<Toaster
				position="bottom-right"
				duration={2800}
				offset="16px"
				gap={8}
				closeButton
				toastOptions={{
					style: {
						background: "var(--background-neutral)",
						color: "var(--foreground-neutral)",
						border: "1px solid var(--border-neutral-faded)",
						borderRadius: "10px",
						boxShadow: "var(--shadow-modal)",
						fontFamily: "var(--font-sans)",
						fontSize: "13px",
						lineHeight: "1.4",
						padding: "10px 14px",
						width: "320px",
					},
				}}
			/>
		</div>
	);
};

/**
 * Sidebar wrapper classes: a static sticky column from md up, a fixed slide-in
 * drawer below md (toggled by the hamburger).
 */
const cnSidebar = (open: boolean): string =>
	[
		"z-50 shrink-0 transition-transform duration-300 ease-out",
		"max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:w-[280px] max-md:p-2",
		open ? "max-md:translate-x-0" : "max-md:-translate-x-[110%]",
		"md:sticky md:top-0 md:h-screen md:translate-x-0",
	].join(" ");

export default ShareView;

import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import { OpenInApp } from "#/components/OpenInApp";
import { ShareModeration } from "#/components/ShareModeration";
import { ShareView } from "#/components/ShareView";
import { buildAppPreviewSnapshot, buildPreviewSnapshot } from "#/lib/share/fixture";

/**
 * Dev-only fixture route used by the screenshot harness to render the public
 * viewer offline (no live share required). Excluded from production output.
 */
export const Route = createFileRoute("/preview")({
	head: () => ({
		meta: [
			{ title: "Vibe Search · Preview" },
			{ name: "robots", content: "noindex, nofollow" },
		],
	}),
	validateSearch: (search: Record<string, unknown>): { kind?: string } =>
		typeof search.kind === "string" ? { kind: search.kind } : {},
	component: PreviewRoute,
});

function PreviewRoute() {
	// `?kind=place | places | recipe | collection` shows a link shared from the app.
	const { kind = "" } = Route.useSearch();
	const snapshot = useMemo(() => buildAppPreviewSnapshot(kind) ?? buildPreviewSnapshot(), [kind]);

	if (!import.meta.env.DEV) {
		return (
			<main className="page-wrap px-4 pb-12 pt-20 text-center">
				<h1 className="display-title text-3xl font-semibold text-foreground-neutral">
					Preview unavailable
				</h1>
				<p className="mx-auto mt-3 max-w-xl text-sm text-foreground-secondary">
					This fixture route only renders in development.
				</p>
			</main>
		);
	}

	return (
		<ShareView
			snapshot={snapshot}
			title={snapshot.title}
			description={snapshot.description}
			createdAt={snapshot.createdAt}
			actions={kind ? <OpenInApp token="pub_preview.sec_preview" compact /> : undefined}
			footer={kind ? <ShareModeration token="pub_preview.sec_preview" version={1} onBlockChange={() => undefined} /> : undefined}
		/>
	);
}

import { createFileRoute } from "@tanstack/react-router";
import { PinGate } from "#/components/PinGate";

/** Dev-only preview of the PIN gate for the screenshot harness. */
export const Route = createFileRoute("/preview-pin")({
	head: () => ({
		meta: [
			{ title: "Vibe Search · PIN preview" },
			{ name: "robots", content: "noindex, nofollow" },
		],
	}),
	component: PreviewPinRoute,
});

function PreviewPinRoute() {
	if (!import.meta.env.DEV) {
		return (
			<main className="page-wrap px-4 pb-12 pt-20 text-center">
				<h1 className="display-title text-3xl font-semibold text-foreground-neutral">
					Preview unavailable
				</h1>
			</main>
		);
	}
	return (
		<PinGate
			publicId="pub_preview000"
			publicSecret="sec_preview000"
			onUnlocked={() => {}}
		/>
	);
}

import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { OpenInApp } from "#/components/OpenInApp";
import { PinGate } from "#/components/PinGate";
import { ShareView } from "#/components/ShareView";
import { getPublicShare } from "#/lib/share/share-api";
import type { PublicShareResponse } from "#/lib/share/types";

type ActiveShare = Extract<PublicShareResponse, { status: "active" }>;

const PUBLIC_ID_REGEX = /^pub_[A-Za-z0-9_-]+$/;
const PUBLIC_SECRET_REGEX = /^sec_[A-Za-z0-9_-]+$/;

function parseToken(
	token: string,
): { publicId: string; publicSecret: string } | null {
	const dot = token.indexOf(".");
	if (dot === -1) return null;
	const publicId = token.slice(0, dot);
	const publicSecret = token.slice(dot + 1);
	if (!PUBLIC_ID_REGEX.test(publicId)) return null;
	if (!PUBLIC_SECRET_REGEX.test(publicSecret)) return null;
	return { publicId, publicSecret };
}

export const Route = createFileRoute("/s/$token")({
	head: () => ({
		meta: [
			{ title: "Vibe Search · Shared tabs" },
			{
				name: "description",
				content: "A read-only snapshot of shared Vibe Search tabs.",
			},
		],
	}),
	params: {
		parse: (raw) => {
			const token = raw.token as string;
			const parsed = parseToken(token);
			if (!parsed) {
				throw new Error("Invalid share link format.");
			}
			return {
				...raw,
				publicId: parsed.publicId,
				publicSecret: parsed.publicSecret,
			};
		},
	},
	loader: async ({ params }) => {
		const parsed = parseToken(params.token);
		if (!parsed) {
			const fallback: PublicShareResponse = {
				status: "not_found",
				error: "Invalid share link format.",
			};
			return fallback;
		}
		const data = (await getPublicShare({
			data: parsed,
		})) as PublicShareResponse;
		return data;
	},
	component: PublicShareRoute,
	errorComponent: ShareErrorBoundary,
});

function PublicShareRoute() {
	const payload = Route.useLoaderData();
	const params = Route.useParams();
	const [unlocked, setUnlocked] = useState<ActiveShare | null>(null);

	const active: ActiveShare | null =
		unlocked ?? (payload && payload.status === "active" ? payload : null);

	if (active) {
		return (
			<>
				<OpenInApp token={params.token} />
				<ShareView
					snapshot={active.snapshot}
					title={active.share.title}
					description={active.share.description}
					createdAt={active.share.createdAt}
				/>
			</>
		);
	}

	if (!payload) {
		return <NotFoundShare message="Share data is unavailable." />;
	}

	if (payload.status === "revoked") {
		return <RevokedShare expired={payload.error === "SHARE_EXPIRED"} />;
	}

	if (payload.status === "not_found") {
		return <NotFoundShare message={payload.error} />;
	}

	if (payload.status === "pin_required" || payload.status === "pin_invalid") {
		const parsed = parseToken(params.token);
		if (!parsed) return <NotFoundShare message="Invalid share link." />;
		return (
			<PinGate
				publicId={parsed.publicId}
				publicSecret={parsed.publicSecret}
				onUnlocked={setUnlocked}
			/>
		);
	}

	return <NotFoundShare message="Share data is unavailable." />;
}

function AboutLink() {
	return (
		<a
			href="https://vibesearch.app"
			className="mt-6 inline-block rounded-full border border-border-neutral-faded bg-background-neutral px-4 py-2 text-sm no-underline text-foreground-neutral"
		>
			About Vibe Search
		</a>
	);
}

function RevokedShare({ expired = false }: { expired?: boolean }) {
	return (
		<main className="page-wrap px-4 pb-12 pt-20 text-center">
			<p className="island-kicker mb-2 text-foreground-tertiary">
				Vibe Search · Share
			</p>
			<h1 className="display-title text-3xl font-semibold text-foreground-neutral">
				{expired ? "This link has expired" : "This link has been revoked"}
			</h1>
			<p className="mx-auto mt-3 max-w-xl text-sm text-foreground-secondary">
				{expired
					? "The owner set this link to stop working after a time. Ask them for a new one."
					: "The owner removed this share, so it no longer serves the snapshot."}
			</p>
			<AboutLink />
		</main>
	);
}

function NotFoundShare({ message }: { message: string }) {
	return (
		<main className="page-wrap px-4 pb-12 pt-20 text-center">
			<p className="island-kicker mb-2 text-foreground-tertiary">
				Vibe Search · Share
			</p>
			<h1 className="display-title text-3xl font-semibold text-foreground-neutral">
				Share not found
			</h1>
			<p className="mx-auto mt-3 max-w-xl text-sm text-foreground-secondary">
				{message ||
					"We couldn't resolve that share link. Check the URL or try a fresh one."}
			</p>
			<AboutLink />
		</main>
	);
}

function ShareErrorBoundary({ error }: { error: Error }) {
	return (
		<main className="page-wrap px-4 pb-12 pt-20 text-center">
			<p className="island-kicker mb-2 text-foreground-tertiary">
				Vibe Search · Share
			</p>
			<h1 className="display-title text-3xl font-semibold text-foreground-neutral">
				Couldn&apos;t load this share
			</h1>
			<p className="mx-auto mt-3 max-w-xl text-sm text-foreground-secondary">
				{error?.message || "Unexpected error loading the share."}
			</p>
		</main>
	);
}

export default Route;

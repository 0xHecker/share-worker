import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { OpenInApp } from "#/components/OpenInApp";
import { PinGate } from "#/components/PinGate";
import { ShareView } from "#/components/ShareView";
import { ShareModeration } from "#/components/ShareModeration";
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

/** The first picture among the saves, for the link preview in chat apps. */
function coverOf(share: ActiveShare): string | undefined {
	const presentation = share.snapshot.presentation;
	const subjectCover =
		presentation?.kind === "recipe"
			? presentation.recipe.imageUrl
			: presentation?.kind === "places"
				? presentation.spots.find((spot) => spot.photoUrl)?.photoUrl
				: undefined;
	if (subjectCover && /^https:\/\//.test(subjectCover)) return subjectCover;
	for (const item of share.snapshot.items) {
		const picture =
			item.displayImageUrl ||
			item.media?.find((media) => media.thumbnailUrl)?.thumbnailUrl ||
			item.media?.find((media) => media.type === "image")?.s3Url;
		if (picture && /^https:\/\//.test(picture)) return picture;
	}
	return undefined;
}

/**
 * What a chat app shows before the link is opened: what is in it and who
 * shared it. Saves from the app get their own words; tab shares keep theirs.
 */
function headFor(payload: PublicShareResponse | undefined) {
	if (!payload || payload.status !== "active") {
		return {
			meta: [
				{ title: "Shared link · Vibesearch" },
				{ name: "description", content: "A read-only page of saves shared from Vibesearch." },
			],
		};
	}
	const savesOnly = payload.snapshot.folders.length === 0;
	const count = payload.snapshot.items.length;
	const sharer = payload.snapshot.sharedBy?.name;
	const presentation = savesOnly ? payload.snapshot.presentation : undefined;
	const what =
		presentation?.kind === "recipe"
			? "a recipe"
			: presentation?.kind === "places"
				? presentation.spots.length === 1
					? "a place"
					: `${presentation.spots.length} places in ${presentation.name}`
				: presentation?.kind === "collection"
					? `a collection of ${count} ${count === 1 ? "save" : "saves"}`
					: savesOnly
						? `${count} ${count === 1 ? "save" : "saves"}`
						: `${count} ${count === 1 ? "tab" : "tabs"}`;
	const title = payload.share.title || payload.snapshot.title || "Shared link";
	const description = sharer ? `${sharer} shared ${what} with you on Vibesearch.` : `${what[0]!.toUpperCase()}${what.slice(1)} shared on Vibesearch.`;
	const cover = coverOf(payload);
	return {
		meta: [
			{ title: `${title} · Vibesearch` },
			{ name: "description", content: description },
			{ property: "og:type", content: "website" },
			{ property: "og:site_name", content: "Vibesearch" },
			{ property: "og:title", content: title },
			{ property: "og:description", content: description },
			...(cover ? [{ property: "og:image", content: cover }] : []),
			{ name: "twitter:card", content: cover ? "summary_large_image" : "summary" },
			{ name: "twitter:title", content: title },
			{ name: "twitter:description", content: description },
		],
	};
}

export const Route = createFileRoute("/s/$token")({
	head: ({ loaderData }) => headFor(loaderData as PublicShareResponse | undefined),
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
	const { token } = Route.useParams();
	return <PublicShareContent key={token} token={token} payload={payload} />;
}

function PublicShareContent({ token, payload }: { token: string; payload: PublicShareResponse | undefined }) {
	const [unlocked, setUnlocked] = useState<ActiveShare | null>(null);
	const [pin, setPin] = useState<string>();
	const [blocked, setBlocked] = useState(payload?.status === "blocked");

	if (blocked) {
		return (
			<main className="page-wrap px-4 pt-16">
				<h1 className="display-title text-3xl font-semibold">You blocked this person</h1>
				<p className="mt-3 text-foreground-secondary">Links they share don't open in this browser.</p>
				<ShareModeration token={token} pin={pin} blocked onBlockChange={() => window.location.reload()} />
			</main>
		);
	}

	const active: ActiveShare | null =
		unlocked ?? (payload && payload.status === "active" ? payload : null);

	if (active) {
		const moderation = <ShareModeration token={token} pin={pin} version={active.share.version} onBlockChange={setBlocked} />;
		const savesOnly = active.snapshot.folders.length === 0;
		return (
			<>
				{savesOnly ? null : (
					<>
						<OpenInApp token={token} />
						{moderation}
					</>
				)}
				<ShareView
					snapshot={active.snapshot}
					title={active.share.title}
					description={active.share.description}
					createdAt={active.share.createdAt}
					actions={savesOnly ? <OpenInApp token={token} compact /> : undefined}
					footer={savesOnly ? moderation : undefined}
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
		const parsed = parseToken(token);
		if (!parsed) return <NotFoundShare message="Invalid share link." />;
		return (
			<PinGate
				publicId={parsed.publicId}
				publicSecret={parsed.publicSecret}
				onUnlocked={(share, enteredPin) => {
					setUnlocked(share);
					setPin(enteredPin);
				}}
				onBlocked={(enteredPin) => {
					setPin(enteredPin);
					setBlocked(true);
				}}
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
			About Vibesearch
		</a>
	);
}

function RevokedShare({ expired = false }: { expired?: boolean }) {
	return (
		<main className="page-wrap px-4 pb-12 pt-20 text-center">
			<p className="island-kicker mb-2 text-foreground-tertiary">
				Vibesearch · Shared link
			</p>
			<h1 className="display-title text-3xl font-semibold text-foreground-neutral">
				{expired ? "This link has stopped working" : "This link was turned off"}
			</h1>
			<p className="mx-auto mt-3 max-w-xl text-sm text-foreground-secondary">
				{expired
					? "The person who shared it set it to work for a limited time. Ask them for a new link."
					: "The person who shared it turned it off. Ask them for a new link."}
			</p>
			<AboutLink />
		</main>
	);
}

function NotFoundShare({ message }: { message: string }) {
	return (
		<main className="page-wrap px-4 pb-12 pt-20 text-center">
			<p className="island-kicker mb-2 text-foreground-tertiary">
				Vibesearch · Shared link
			</p>
			<h1 className="display-title text-3xl font-semibold text-foreground-neutral">
				This link doesn't work
			</h1>
			<p className="mx-auto mt-3 max-w-xl text-sm text-foreground-secondary">
				{message && !/share|resolve|format/i.test(message)
					? message
					: "Check that you have the whole link. If you do, ask the person who shared it for a new one."}
			</p>
			<AboutLink />
		</main>
	);
}

function ShareErrorBoundary(_props: { error: Error }) {
	return (
		<main className="page-wrap px-4 pb-12 pt-20 text-center">
			<p className="island-kicker mb-2 text-foreground-tertiary">
				Vibesearch · Shared link
			</p>
			<h1 className="display-title text-3xl font-semibold text-foreground-neutral">
				Couldn&apos;t open this link
			</h1>
			<p className="mx-auto mt-3 max-w-xl text-sm text-foreground-secondary">
				Something went wrong on our side. Reload the page to try again.
			</p>
		</main>
	);
}

export default Route;

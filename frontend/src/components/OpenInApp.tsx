import { useEffect, useState } from "react";

const ANDROID_PACKAGE = "app.vibesearch.mobile";
const WEB_APP = "https://app.vibesearch.app";

/**
 * Ways into Vibesearch from a shared link. `compact` sits in the page header,
 * beside the title; the full row sits above a tab share.
 *
 * "Save to Vibesearch" opens the same link in the web app, where a signed-in
 * reader can save each save, or all of them, into their own library.
 *
 * "Open in the app" on Android phones: with the app installed and its App
 * Link verified, Android opens the app before this page loads. Mail and chat
 * apps often keep links in their own browser instead; this button hands the
 * same link to the app there. Without the app, Chrome stays on this page (the
 * fallback URL is the page itself).
 */
export function OpenInApp({ token, compact = false }: { token: string; compact?: boolean }) {
	const [intent, setIntent] = useState<string | null>(null);

	useEffect(() => {
		if (!/Android/i.test(navigator.userAgent)) return;
		const fallback = encodeURIComponent(window.location.href);
		setIntent(
			`intent://${window.location.host}/s/${token}#Intent;scheme=https;package=${ANDROID_PACKAGE};S.browser_fallback_url=${fallback};end`,
		);
	}, [token]);

	const quiet =
		"inline-flex h-9 items-center rounded-full border border-border-neutral-faded bg-background-neutral px-4 text-sm font-medium no-underline text-foreground-neutral transition-colors hover:bg-background-page-secondary";
	const strong =
		"inline-flex h-9 items-center rounded-full bg-foreground-neutral px-4 text-sm font-medium no-underline text-background-page transition-opacity hover:opacity-90";
	// With the app on an Android phone, opening it is the main way in; elsewhere, saving in the web app is.
	const save = (
		<a href={`${WEB_APP}/s/${token}`} className={intent ? quiet : strong}>
			Save to my library
		</a>
	);
	return (
		<div
			className={
				compact
					? "flex flex-wrap items-center gap-2 *:flex-1 *:justify-center sm:mt-0.5 sm:justify-end sm:*:flex-none"
					: "mx-auto mt-4 flex w-full max-w-5xl flex-wrap justify-end gap-2 px-4"
			}
		>
			{intent ? (
				<a href={intent} className={strong}>
					Open in the app
				</a>
			) : null}
			{save}
		</div>
	);
}

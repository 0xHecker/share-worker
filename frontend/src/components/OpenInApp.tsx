import { useEffect, useState } from "react";

const ANDROID_PACKAGE = "app.vibesearch.mobile";
const WEB_APP = "https://app.vibesearch.app";

/**
 * Ways into Vibesearch from a shared link.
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
export function OpenInApp({ token }: { token: string }) {
	const [intent, setIntent] = useState<string | null>(null);

	useEffect(() => {
		if (!/Android/i.test(navigator.userAgent)) return;
		const fallback = encodeURIComponent(window.location.href);
		setIntent(
			`intent://${window.location.host}/s/${token}#Intent;scheme=https;package=${ANDROID_PACKAGE};S.browser_fallback_url=${fallback};end`,
		);
	}, [token]);

	return (
		<div className="mx-auto mt-4 flex w-full max-w-5xl flex-wrap justify-end gap-2 px-4">
			<a
				href={`${WEB_APP}/s/${token}`}
				className="inline-block rounded-full border border-border-neutral-faded bg-background-neutral px-4 py-2 text-sm font-medium no-underline text-foreground-neutral"
			>
				Save to Vibesearch
			</a>
			{intent ? (
				<a
					href={intent}
					className="inline-block rounded-full border border-border-neutral-faded bg-background-neutral px-4 py-2 text-sm font-medium no-underline text-foreground-neutral"
				>
					Open in the app
				</a>
			) : null}
		</div>
	);
}

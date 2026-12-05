import { useEffect, useState } from "react";

const ANDROID_PACKAGE = "app.vibesearch.mobile";

/**
 * "Open in the app" on Android phones.
 *
 * With the app installed and its App Link verified, Android opens the app
 * before this page loads. Mail and chat apps often keep links in their own
 * browser instead; this button hands the same link to the app there. Without
 * the app, Chrome stays on this page (the fallback URL is the page itself).
 */
export function OpenInApp({ token }: { token: string }) {
	const [href, setHref] = useState<string | null>(null);

	useEffect(() => {
		if (!/Android/i.test(navigator.userAgent)) return;
		const fallback = encodeURIComponent(window.location.href);
		setHref(
			`intent://${window.location.host}/s/${token}#Intent;scheme=https;package=${ANDROID_PACKAGE};S.browser_fallback_url=${fallback};end`,
		);
	}, [token]);

	if (!href) return null;
	return (
		<div className="mx-auto mt-4 flex w-full max-w-5xl justify-end px-4">
			<a
				href={href}
				className="inline-block rounded-full border border-border-neutral-faded bg-background-neutral px-4 py-2 text-sm font-medium no-underline text-foreground-neutral"
			>
				Open in the app
			</a>
		</div>
	);
}

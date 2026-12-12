import { useState, type FormEvent } from "react";
import { Button } from "#/components/ui/button";
import { moderateShare } from "#/lib/share/share-api";

const reasons = [
	["sexual-content", "Nudity or sexual content"],
	["violence", "Graphic violence"],
	["harassment", "Harassment or hate"],
	["privacy", "Private information"],
	["other", "Something else"],
] as const;
type Reason = (typeof reasons)[number][0];

export function ShareModeration({ token, pin, version, blocked, onBlockChange }: {
	token: string;
	pin?: string;
	version?: number;
	blocked?: boolean;
	onBlockChange: (blocked: boolean) => void;
}) {
	const [reportOpen, setReportOpen] = useState(false);
	const [target, setTarget] = useState<"content" | "publisher">("content");
	const [reason, setReason] = useState<Reason | "">("");
	const [message, setMessage] = useState("");
	const [busy, setBusy] = useState(false);

	async function submit(action: "block" | "unblock" | { target: "content" | "publisher"; reason: Reason; version: number }) {
		setBusy(true);
		setMessage("");
		try {
			const result = await moderateShare({ data: { secretPair: token, pin, action } });
			if (result.error) {
				setMessage(result.error);
				return;
			}
			if (typeof action === "string") {
				onBlockChange(action === "block");
				return;
			}
			setReportOpen(false);
			setReason("");
			setMessage("Report sent. We read every report. Thank you.");
		} catch {
			setMessage("Couldn't update this link. Try again.");
		} finally {
			setBusy(false);
		}
	}

	function report(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (reason && version !== undefined) void submit({ target, reason, version });
	}

	const link =
		"inline-flex min-h-9 items-center rounded-md px-1.5 font-medium text-foreground-secondary underline-offset-4 transition-colors hover:text-foreground-neutral hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-neutral disabled:opacity-50";
	const field =
		"h-10 w-full rounded-md border border-border-neutral-faded bg-background-neutral px-3 text-sm text-foreground-neutral focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-neutral sm:w-auto";
	return (
		<section aria-label="Shared link safety" className="mx-auto mt-10 w-full max-w-5xl border-t border-border-neutral-faded pt-3">
			<div className="-mx-1.5 flex flex-wrap items-center text-xs">
				{blocked ? (
					<button type="button" className={link} disabled={busy} onClick={() => void submit("unblock")}>
						Unblock this person
					</button>
				) : (
					<>
						<button type="button" className={link} disabled={busy} aria-expanded={reportOpen} onClick={() => setReportOpen(!reportOpen)}>
							Report this page
						</button>
						<span aria-hidden className="text-foreground-tertiary">·</span>
						<button
							type="button"
							className={link}
							disabled={busy}
							onClick={() => {
								if (window.confirm("Block this person? Links they share won't open in this browser.")) void submit("block");
							}}
						>
							Block this person
						</button>
					</>
				)}
			</div>
			{!blocked && reportOpen && (
				<form onSubmit={report} className="mt-2 grid gap-3 rounded-semi bg-background-neutral p-4 shadow-[0_1px_4px_0_var(--shadow-card-color)] sm:flex sm:flex-wrap sm:items-end">
					<label className="grid gap-1.5 text-xs font-medium text-foreground-secondary">
						What are you reporting?
						<select className={field} value={target} onChange={(event) => setTarget(event.target.value === "publisher" ? "publisher" : "content")}>
							<option value="content">What was shared</option>
							<option value="publisher">The person who shared it</option>
						</select>
					</label>
					<label className="grid gap-1.5 text-xs font-medium text-foreground-secondary">
						Reason
						<select className={field} value={reason} onChange={(event) => setReason(reasons.find(([value]) => value === event.target.value)?.[0] ?? "")} required>
							<option value="" disabled>Choose a reason</option>
							{reasons.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
						</select>
					</label>
					<div className="flex gap-2">
						<Button type="submit" disabled={!reason || busy}>Send report</Button>
						<Button type="button" variant="ghost" onClick={() => setReportOpen(false)}>Cancel</Button>
					</div>
				</form>
			)}
			{message && <p role="status" className="mt-2 px-0 text-sm text-foreground-neutral">{message}</p>}
		</section>
	);
}

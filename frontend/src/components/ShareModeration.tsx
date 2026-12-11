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

	return (
		<section aria-label="Shared link safety" className="mx-auto mt-10 w-full max-w-5xl space-y-3 border-t border-border-neutral-faded px-1 pt-4">
			<div className="flex flex-wrap items-center gap-1 text-sm text-foreground-tertiary">
				{blocked ? (
					<Button variant="ghost" size="sm" disabled={busy} onClick={() => void submit("unblock")}>Unblock this person</Button>
				) : (
					<>
						<span className="mr-1">Something wrong with this page?</span>
						<Button variant="ghost" size="sm" disabled={busy} aria-expanded={reportOpen} onClick={() => setReportOpen(!reportOpen)}>Report it</Button>
						<Button variant="ghost" size="sm" disabled={busy} onClick={() => {
							if (window.confirm("Block this person? Links they share won't open in this browser.")) void submit("block");
						}}>Block this person</Button>
					</>
				)}
			</div>
			{!blocked && reportOpen && (
				<form onSubmit={report} className="flex flex-wrap items-end gap-3">
					<label className="grid gap-1 text-sm">
						What are you reporting?
						<select className="rounded-md border bg-background-neutral p-2" value={target} onChange={(event) => setTarget(event.target.value === "publisher" ? "publisher" : "content")}>
							<option value="content">What was shared</option>
							<option value="publisher">The person who shared it</option>
						</select>
					</label>
					<label className="grid gap-1 text-sm">
						Reason
						<select className="rounded-md border bg-background-neutral p-2" value={reason} onChange={(event) => setReason(reasons.find(([value]) => value === event.target.value)?.[0] ?? "")} required>
							<option value="" disabled>Choose a reason</option>
							{reasons.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
						</select>
					</label>
					<Button type="submit" disabled={!reason || busy}>Send report</Button>
				</form>
			)}
			{message && <p role="status" className="text-sm">{message}</p>}
		</section>
	);
}

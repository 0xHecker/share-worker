import { Eye, EyeOff, KeyRound, Loader2, LockKeyhole } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Button } from "#/components/ui/button";
import { getPublicShare } from "#/lib/share/share-api";
import type { PublicShareResponse } from "#/lib/share/types";
import { cn } from "#/lib/utils";

type ActiveShare = Extract<PublicShareResponse, { status: "active" }>;

interface PinGateProps {
	publicId: string;
	publicSecret: string;
	onUnlocked: (payload: ActiveShare, pin: string) => void;
	onBlocked?: (pin: string) => void;
}

export const PinGate = ({
	publicId,
	publicSecret,
	onUnlocked,
	onBlocked,
}: PinGateProps) => {
	const [pin, setPin] = useState("");
	const [reveal, setReveal] = useState(false);
	const [status, setStatus] = useState<"idle" | "checking">("idle");
	const [error, setError] = useState<string | null>(null);
	const [shakeKey, setShakeKey] = useState(0);
	const inputRef = useRef<HTMLInputElement>(null);
	const errorId = useId();

	const submit = async (event: React.FormEvent) => {
		event.preventDefault();
		const value = pin.trim();
		if (!value || status === "checking") return;
		setStatus("checking");
		setError(null);
		try {
			const result = (await getPublicShare({
				data: { publicId, publicSecret, pin: value },
			})) as PublicShareResponse;
			if (result.status === "active") {
				onUnlocked(result, value);
				return;
			}
			if (result.status === "blocked" && onBlocked) {
				onBlocked(value);
				return;
			}
			if (result.status === "pin_invalid" || result.status === "pin_required") {
				setError("That PIN didn't match. Try again.");
			} else if (result.status === "revoked") {
				setError("This share has been revoked by its owner.");
			} else {
				setError("We couldn't open this share. Check the link and try again.");
			}
		} catch {
			setError("Something went wrong. Please try again.");
		} finally {
			setStatus("idle");
			setShakeKey((k) => k + 1);
			requestAnimationFrame(() => inputRef.current?.focus());
		}
	};

	return (
		<main className="grid min-h-dvh place-items-center bg-background-page px-4 py-10">
			<section
				className="w-full max-w-sm animate-in fade-in-0 slide-in-from-bottom-2 duration-300 ease-out"
				aria-labelledby="pin-gate-title"
			>
				<div className="flex flex-col items-center text-center">
					<span className="grid size-14 place-items-center rounded-2xl border border-accent-faded bg-accent-faded/60 text-accent shadow-sm">
						<LockKeyhole size={26} strokeWidth={2} aria-hidden="true" />
					</span>
					<p className="island-kicker mt-5 text-foreground-tertiary">
						Vibe Search · Protected share
					</p>
					<h1
						id="pin-gate-title"
						className="display-title mt-1.5 text-pretty text-2xl font-semibold text-foreground-neutral"
					>
						This share is locked
					</h1>
					<p className="mt-2 text-sm leading-relaxed text-foreground-secondary">
						The owner protected this snapshot with a PIN. Enter it below to view
						the shared tabs.
					</p>
				</div>

				<form onSubmit={submit} className="mt-6">
					<div
						key={shakeKey}
						className={cn(
							"relative",
							error && "motion-safe:animate-[vs-shake_0.4s_ease-in-out]",
						)}
					>
						<input
							ref={inputRef}
							value={pin}
							onChange={(event) => setPin(event.target.value)}
							type={reveal ? "text" : "password"}
							inputMode="text"
							autoComplete="off"
							autoCapitalize="off"
							autoCorrect="off"
							spellCheck={false}
							maxLength={32}
							aria-label="Share PIN"
							aria-invalid={!!error}
							aria-describedby={error ? errorId : undefined}
							placeholder="Enter PIN"
							className={cn(
								"h-14 w-full rounded-2xl border bg-background-neutral pl-5 pr-12 text-center font-mono text-xl tracking-[0.35em] text-foreground-neutral shadow-sm outline-none transition-[border-color,box-shadow] duration-150 placeholder:tracking-normal placeholder:font-sans placeholder:text-foreground-tertiary",
								error
									? "border-border-danger focus:ring-2 focus:ring-border-danger/40"
									: "border-border-neutral-faded focus:border-accent focus:ring-2 focus:ring-accent/30",
							)}
						/>
						<button
							type="button"
							onClick={() => {
								setReveal((r) => !r);
								inputRef.current?.focus();
							}}
							aria-label={reveal ? "Hide PIN" : "Show PIN"}
							aria-pressed={reveal}
							className="absolute right-2 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-xl text-foreground-tertiary transition-colors hover:bg-background-neutral-faded hover:text-foreground-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-neutral/70"
						>
							{reveal ? <EyeOff size={18} /> : <Eye size={18} />}
						</button>
					</div>

					{error && (
						<p
							id={errorId}
							role="alert"
							className="mt-2 text-center text-sm text-foreground-danger"
						>
							{error}
						</p>
					)}

					<Button
						type="submit"
						disabled={!pin.trim() || status === "checking"}
						className="mt-4 h-12 w-full gap-2 rounded-2xl text-base"
					>
						{status === "checking" ? (
							<>
								<Loader2 size={18} className="animate-spin" />
								Checking…
							</>
						) : (
							<>
								<KeyRound size={18} />
								Unlock share
							</>
						)}
					</Button>
				</form>

				<p className="mt-5 text-center text-xs text-foreground-tertiary">
					Don&apos;t have the PIN? Ask whoever shared this link with you.
				</p>
			</section>
		</main>
	);
};

export default PinGate;

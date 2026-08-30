import { Search, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { cn } from "#/lib/utils";

interface SearchBarProps {
	value: string;
	onChange: (next: string) => void;
	placeholder?: string;
}

export const SearchBar = ({
	value,
	onChange,
	placeholder = "Search this share…",
}: SearchBarProps) => {
	const inputRef = useRef<HTMLInputElement | null>(null);

	useEffect(() => {
		const onDocKeyDown = (event: KeyboardEvent) => {
			if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
				event.preventDefault();
				inputRef.current?.focus();
				return;
			}
			if (
				event.key === "/" &&
				!event.metaKey &&
				!event.ctrlKey &&
				!event.altKey
			) {
				const target = event.target as HTMLElement | null;
				const typing =
					!!target &&
					(target.tagName === "INPUT" ||
						target.tagName === "TEXTAREA" ||
						target.isContentEditable);
				if (typing) return;
				event.preventDefault();
				inputRef.current?.focus();
			}
		};
		document.addEventListener("keydown", onDocKeyDown);
		return () => document.removeEventListener("keydown", onDocKeyDown);
	}, []);

	return (
		<div className="relative mx-auto w-full max-w-5xl">
			<div
				onClick={() => inputRef.current?.focus()}
				className={cn(
					"group/field flex items-center gap-3 rounded-3xl bg-background-neutral py-2.5 pl-5 pr-2.5",
					"shadow-[0_0_0_1px_rgba(0,0,0,0.08),0_2px_4px_-1px_rgba(0,0,0,0.06),0_12px_28px_-12px_rgba(0,0,0,0.12)]",
					"transition-[box-shadow] duration-200 ease-out",
					"focus-within:shadow-[0_0_0_1.5px_var(--color-accent),0_2px_4px_-1px_rgba(255,77,77,0.10),0_14px_32px_-12px_rgba(255,77,77,0.22)]",
				)}
			>
				<Search
					size={22}
					strokeWidth={2.25}
					aria-hidden="true"
					className="shrink-0 text-foreground-icon transition-colors duration-200 group-focus-within/field:text-accent"
				/>
				<input
					ref={inputRef}
					value={value}
					onChange={(event) => onChange(event.target.value)}
					aria-label="Search"
					placeholder={placeholder}
					className={cn(
						"h-12 min-w-[140px] flex-1 border-0 bg-transparent px-0 font-serif text-[2rem] italic outline-none",
						"caret-accent selection:bg-accent/15 placeholder:text-foreground-secondary/90",
						"focus:outline-none",
					)}
				/>
				<div className="flex shrink-0 items-center gap-2 self-center">
					{value.length > 0 && (
						<button
							type="button"
							aria-label="Clear search"
							title="Clear search"
							onClick={(event) => {
								event.stopPropagation();
								onChange("");
								window.requestAnimationFrame(() => inputRef.current?.focus());
							}}
							className={cn(
								"grid size-10 shrink-0 place-items-center rounded-full text-foreground-tertiary",
								"transition-colors hover:bg-background-neutral-faded hover:text-foreground-neutral",
								"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-neutral/70",
								"animate-in fade-in-0 zoom-in-95 duration-150",
								"active:scale-[0.96]",
							)}
						>
							<X size={17} />
						</button>
					)}
					<kbd
						className={
							"hidden h-7 px-2 text-xs sm:inline-flex items-center justify-center rounded-md border border-border-neutral-faded " +
							"bg-background-neutral-faded font-sans text-[10px] font-medium text-foreground-secondary"
						}
					>
						/
					</kbd>
				</div>
			</div>
		</div>
	);
};

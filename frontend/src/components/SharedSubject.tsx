import { ArrowUpRight, Check, Clock, MapPin, Navigation, Star, Users } from "lucide-react";
import { useId, useState } from "react";
import type { SharedPresentation, SharedRecipe, SharedSpot } from "#/lib/share/types";
import { cn } from "#/lib/utils";

/** "1 hr 20 min", "45 min". */
export const minutesLabel = (minutes: number): string => {
	const hours = Math.floor(minutes / 60);
	const rest = Math.round(minutes % 60);
	if (!hours) return `${rest} min`;
	return rest ? `${hours} hr ${rest} min` : `${hours} hr`;
};

const plural = (count: number, one: string, many = `${one}s`) =>
	`${count.toLocaleString()} ${count === 1 ? one : many}`;

/** What the link is, for the line under the title: "Recipe", "12 places". */
export const presentationMeta = (presentation: SharedPresentation, saves: number): string => {
	if (presentation.kind === "recipe") return "Recipe";
	if (presentation.kind === "places") {
		const where = presentation.within ? ` · ${presentation.within}` : "";
		if (presentation.spots.length === 1) return `Place${where}`;
		return `${plural(presentation.spots.length, "place")}${where}`;
	}
	return `Collection · ${plural(saves, "save")}`;
};

const linkClass =
	"inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium no-underline transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-foreground-neutral/40 focus-visible:ring-offset-2";

/** `wide`: the only place in the link. The page title already names it, so the card doesn't. */
function SpotCard({ spot, wide, keepRhythm }: { spot: SharedSpot; wide: boolean; keepRhythm: boolean }) {
	const facts = [
		spot.category,
		spot.price,
	].filter(Boolean);
	return (
		<article
			className={cn(
				"flex flex-col overflow-hidden rounded-semi bg-background-neutral shadow-[0_1px_4px_0_var(--shadow-card-color)]",
				wide && "sm:flex-row",
			)}
		>
			{spot.photoUrl ? (
				<div className={cn("relative shrink-0 bg-background-highlight", wide ? "aspect-[16/10] sm:aspect-auto sm:w-[42%]" : "aspect-[2/1] sm:aspect-[16/10]")}>
					<img
						src={spot.photoUrl}
						alt=""
						loading="lazy"
						decoding="async"
						referrerPolicy="no-referrer"
						className="absolute inset-0 size-full object-cover"
					/>
				</div>
			) : keepRhythm ? (
				// Beside cards with photos, a quiet band keeps the row even; a phone shows one column and needs none.
				<div aria-hidden className="hidden aspect-[16/10] place-items-center bg-background-highlight text-foreground-icon sm:grid">
					<MapPin className="size-6" strokeWidth={1.5} />
				</div>
			) : null}
			<div className="flex min-w-0 flex-1 flex-col gap-2 p-4">
				<div className="flex flex-col gap-1">
					<h3 className={cn("font-serif text-2xl leading-7 font-medium italic text-foreground-neutral break-words", wide && "sr-only")}>{spot.name}</h3>
					{facts.length || spot.rating ? (
						<p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-foreground-secondary">
							{spot.rating ? (
								<span className="inline-flex items-center gap-1 font-medium text-foreground-neutral">
									<Star className="size-3 fill-current" aria-hidden />
									<span>
										{spot.rating.toFixed(1)}
										<span className="sr-only"> out of 5</span>
									</span>
									{spot.reviewCount ? (
										<span className="font-normal text-foreground-secondary">({spot.reviewCount.toLocaleString()})</span>
									) : null}
								</span>
							) : null}
							{facts.map((fact) => (
								<span key={fact} className="before:mr-2 before:content-['·'] first:before:hidden">
									{fact}
								</span>
							))}
						</p>
					) : null}
					{spot.address ? (
						<p className="flex items-start gap-1.5 text-xs text-foreground-secondary">
							<MapPin className="mt-px size-3 shrink-0" aria-hidden />
							<span className="line-clamp-2">{spot.address}</span>
						</p>
					) : null}
				</div>
				{spot.quote ? (
					<blockquote className="border-l-2 border-border-neutral pl-3 text-sm leading-relaxed text-foreground-neutral">
						<p className="line-clamp-4">{spot.quote}</p>
					</blockquote>
				) : null}
				{spot.recommends.length ? (
					<div className="flex flex-col gap-1.5">
						<p className="text-[0.69rem] font-bold uppercase tracking-[0.16em] text-foreground-secondary">Worth trying</p>
						<ul className="flex flex-wrap gap-1.5">
							{spot.recommends.map((entry) => (
								<li key={entry} className="rounded-full bg-background-highlight px-2.5 py-1 text-xs text-foreground-neutral">
									{entry}
								</li>
							))}
						</ul>
					</div>
				) : null}
				<div className="mt-auto flex flex-wrap gap-2 pt-1">
					<a
						href={spot.directionsUrl}
						target="_blank"
						rel="noopener noreferrer"
						className={cn(linkClass, "bg-background-inverse text-background-neutral hover:bg-foreground-neutral/90")}
					>
						<Navigation className="size-3.5" aria-hidden />
						Directions
					</a>
					<a
						href={spot.mapsUrl}
						target="_blank"
						rel="noopener noreferrer"
						aria-label="Open in Google Maps"
						className={cn(linkClass, "border border-border-neutral-faded bg-background-neutral text-foreground-neutral hover:bg-background-highlight")}
					>
						Google Maps
						<ArrowUpRight className="size-3.5" aria-hidden />
					</a>
				</div>
			</div>
		</article>
	);
}

function Places({ spots }: { spots: SharedSpot[] }) {
	const one = spots.length === 1;
	const keepRhythm = !one && spots.some((spot) => spot.photoUrl);
	return (
		<section aria-label={one ? "The place" : "The places"} className="mx-auto w-full max-w-5xl">
			<ul className={cn("grid gap-3", !one && "sm:grid-cols-2 lg:grid-cols-3")}>
				{spots.map((spot) => (
					<li key={spot.mapsUrl} className="flex">
						<SpotCard spot={spot} wide={one} keepRhythm={keepRhythm} />
					</li>
				))}
			</ul>
		</section>
	);
}

/** Ingredients you can tick off while you shop or cook. The ticks stay on this page only. */
function Ingredients({ lines }: { lines: string[] }) {
	const [ticked, setTicked] = useState<Set<number>>(() => new Set());
	const id = useId();
	return (
		<section aria-labelledby={`${id}-ingredients`} className="flex flex-col gap-3">
			<h3 id={`${id}-ingredients`} className="text-[0.69rem] font-bold uppercase tracking-[0.16em] text-foreground-secondary">
				Ingredients · {lines.length}
			</h3>
			<ul className="flex flex-col [&>li:last-child>label]:border-b-0">
				{lines.map((line, index) => {
					const done = ticked.has(index);
					return (
						<li key={`${index}:${line}`}>
							<label className="group flex min-h-11 cursor-pointer items-start gap-3 border-b border-border-neutral-faded py-2.5 text-sm leading-relaxed">
								<input
									type="checkbox"
									checked={done}
									onChange={() =>
										setTicked((current) => {
											const next = new Set(current);
											if (next.has(index)) next.delete(index);
											else next.add(index);
											return next;
										})
									}
									className="peer sr-only"
								/>
								<span
									aria-hidden
									className="mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-full border-[1.5px] border-border-neutral text-background-neutral transition-colors group-hover:border-foreground-secondary peer-checked:border-foreground-neutral peer-checked:bg-foreground-neutral peer-focus-visible:ring-2 peer-focus-visible:ring-foreground-neutral/40 peer-focus-visible:ring-offset-2"
								>
									<Check className={cn("size-3 transition-opacity", done ? "opacity-100" : "opacity-0")} strokeWidth={3} />
								</span>
								<span className={cn("text-foreground-neutral transition-colors", done && "text-foreground-secondary line-through decoration-foreground-secondary/60")}>
									{line}
								</span>
							</label>
						</li>
					);
				})}
			</ul>
		</section>
	);
}

function Method({ steps }: { steps: SharedRecipe["steps"] }) {
	const id = useId();
	let number = 0;
	return (
		<section aria-labelledby={`${id}-method`} className="flex flex-col gap-3">
			<h3 id={`${id}-method`} className="text-[0.69rem] font-bold uppercase tracking-[0.16em] text-foreground-secondary">
				Method · {steps.length} {steps.length === 1 ? "step" : "steps"}
			</h3>
			<ol className="flex flex-col gap-4">
				{steps.map((step, index) => {
					number += 1;
					const heading = step.section && step.section !== steps[index - 1]?.section ? step.section : undefined;
					return (
						<li key={`${index}:${step.text.slice(0, 24)}`} className="flex flex-col gap-2">
							{heading ? <p className="pt-1 text-sm font-semibold text-foreground-neutral">{heading}</p> : null}
							<div className="flex gap-3">
								<span
									aria-hidden
									className="grid size-6 shrink-0 place-items-center rounded-full bg-background-highlight text-xs font-semibold tabular-nums text-foreground-neutral"
								>
									{number}
								</span>
								<p className="pt-0.5 text-sm leading-relaxed text-foreground-neutral">
									<span className="sr-only">Step {number}. </span>
									{step.text}
								</p>
							</div>
						</li>
					);
				})}
			</ol>
		</section>
	);
}

function Recipe({ recipe }: { recipe: SharedRecipe }) {
	const facts = [
		recipe.totalMinutes ? { icon: Clock, label: minutesLabel(recipe.totalMinutes) } : null,
		recipe.servings ? { icon: Users, label: `Serves ${recipe.servings}` } : recipe.yield ? { icon: Users, label: `Makes ${recipe.yield}` } : null,
	].filter((fact): fact is { icon: typeof Clock; label: string } => !!fact);
	return (
		<section aria-label="The recipe" className="mx-auto flex w-full max-w-5xl flex-col overflow-hidden rounded-semi bg-background-neutral shadow-[0_1px_4px_0_var(--shadow-card-color)]">
			{recipe.imageUrl ? (
				<div className="relative aspect-[4/3] bg-background-highlight sm:aspect-[21/9] sm:max-h-80">
					<img
						src={recipe.imageUrl}
						alt=""
						decoding="async"
						referrerPolicy="no-referrer"
						className="absolute inset-0 size-full object-cover"
					/>
				</div>
			) : null}
			{facts.length ? (
				<ul className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3.5 sm:px-5">
					{facts.map(({ icon: Icon, label }) => (
						<li key={label} className="flex items-center gap-2 text-sm font-medium text-foreground-neutral">
							<Icon className="size-4 text-foreground-icon" aria-hidden />
							{label}
						</li>
					))}
				</ul>
			) : null}
			<div className={cn("grid gap-8 p-4 sm:p-5 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]", facts.length && "border-t border-border-neutral-faded")}>
				{recipe.ingredients.length ? <Ingredients lines={recipe.ingredients} /> : null}
				{recipe.steps.length ? <Method steps={recipe.steps} /> : null}
				{!recipe.ingredients.length && !recipe.steps.length ? (
					<p className="text-sm text-foreground-secondary">The save below has the full recipe.</p>
				) : null}
			</div>
			{recipe.tips.length ? (
				<div className="border-t border-border-neutral-faded p-4 sm:p-5">
					<h3 className="mb-2 text-[0.69rem] font-bold uppercase tracking-[0.16em] text-foreground-secondary">Tips</h3>
					<ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm leading-relaxed text-foreground-neutral marker:text-foreground-secondary">
						{recipe.tips.map((tip) => (
							<li key={tip}>{tip}</li>
						))}
					</ul>
				</div>
			) : null}
		</section>
	);
}

/**
 * The part of a link that is more than saves: the places with their map links,
 * the recipe written out, or a collection's note. The saves follow underneath.
 */
export function SharedSubject({ presentation }: { presentation: SharedPresentation }) {
	if (presentation.kind === "places") return <Places spots={presentation.spots} />;
	if (presentation.kind === "recipe") return <Recipe recipe={presentation.recipe} />;
	return null;
}

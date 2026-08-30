import type { CSSProperties } from "react";

const DEFAULT_DOT = "#cbd5e1";

/** Subtle tinted background + border for a colored tag chip. */
export const tagChipStyle = (color?: string | null): CSSProperties =>
	color ? { backgroundColor: `${color}1f`, borderColor: `${color}40` } : {};

/** Solid swatch for the tag's color dot. */
export const tagDotStyle = (color?: string | null): CSSProperties => ({
	backgroundColor: color || DEFAULT_DOT,
});

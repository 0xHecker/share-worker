# share-worker/frontend — share permalink viewer

TanStack Start + TanStack Router + TanStack Query + Tailwind v4 + shadcn (new-york / zinc). Deployed to Cloudflare via `@cloudflare/vite-plugin`.

## Commands

- `bun run dev` — vite dev on port 3000
- `bun run build` — production build (server + client)
- `bun run typecheck` — `tsc --noEmit`
- `bun run lint` — `biome lint`
- `bun run check` — `biome check` (lint + format)
- `bun run format` — `biome format --write`
- `bunx tsr generate` — regen route tree after adding/removing routes under `src/routes`

## Layout

- `src/routes/__root.tsx` — root shell, no Header/Footer (full-screen share viewer).
- `src/routes/s/$token.tsx` — public share route. URL format: `/s/{publicId}.{publicSecret}` (single path segment, parsed at request time). Loader calls `getPublicShare` server fn → renders `ShareView`, revoked, or not-found state.
- `src/components/ShareView.tsx` — orchestrates Sidebar + SearchBar + filter pills + TabGroups from a `ShareSnapshotV1`.
- `src/components/Sidebar/Sidebar.tsx` — read-only tree of spaces + tab groups.
- `src/components/Search/SearchBar.tsx` — basic free-text client search.
- `src/components/Search/SearchFilterPills.tsx` — client-side source + `has:image` quick filters (no favorites filter — snapshot excludes `isFavorite`).
- `src/components/TabGroups/*` — read-only port of the extension's tab groups UI. No drag, no edit, no delete: copy/open/preview only.
  - `TabGroups.tsx` — top-level list (no DnD).
  - `TabGroup.tsx` — collapse, copy-all-URLs, open-all. List view virtualizes with `@tanstack/react-virtual` when a folder has > 100 tabs.
  - `FlatItem.tsx`, `GridItem.tsx` — read-only item rows/cards. Grid uses `react-plock` masonry (same lib as extension).
  - `ItemMediaPreview.tsx`, `MediaCarousel.tsx`, `MediaLightboxModal.tsx`, `WebsitePreview.tsx` — media rendering. OPFS media is unsupported (snapshot guarantees only `s3`/`hotlink`); `MediaLightboxModal` is built on the project's `Dialog`, not the extension's `MorphingDialog`.
- `src/components/ui/*` — shadcn primitives ported from the Vibe Search extension, themed to match. Re-exported here as `#/components/ui/*`.
- `src/lib/share/types.ts` — `ShareSnapshotV1`, `SharedItem`, `SharedFolder`, `SharedSpace`, `SharedTag`, `SharedMedia`, `PublicShareResponse`.
- `src/lib/share/share-api.ts` — `getPublicShare` TanStack Start server fn. Hits `${SHARE_API_BASE}/v1/public-shares/{publicId}.{publicSecret}` (defaults to `https://share-worker.shanmukh6789op.workers.dev`). Override base with `SHARE_API_BASE` server env or `VITE_SHARE_API_BASE` build var.
- `src/lib/share/media-embed.ts`, `src/lib/share/ocr-text.ts` — vendored helpers from the extension (YouTube embed via metadata-worker, OCR text concatenation).

## Theme

`src/styles.css` carries the same vibe-search palette — radius tokens, gray scale, accent (#ff4d4d red), background-page amber, serif/sans font stack. Tokens are mapped onto Tailwind v4 `--color-*` tokens so shared shadcn primitives match. Added `--color-border`, `--color-ring`, and `--foreground-darkest` so `border-border`, `outline-ring`, and lightbox backdrops resolve without `@apply` failures.

## Sharing / revocation flow

The viewer hits the share-worker public endpoint. The worker:
- 200 → active snapshot, `ShareView` renders
- 410 → revoked, route renders `RevokedShare`
- 404 / fetch error → `NotFoundShare`

Opt-in for search-engine indexing: the `/s/$token` route sets `<meta name="robots">` to `index, follow` by default; revoke sets no-cache on the worker side. If a share is revoked, it already 410s, so search engines will drop it next crawl.

## What is NOT done here

- Owner UI (create / list / revoke / restore / analytics dashboard) — backend exists in `../src`. Hook it up in a separate `/manage/*` route when needed.
- OPFS promotion UI — already handled by the extension before creating the snapshot; this viewer only consumes the sanitized snapshot.
- Owner token management — the viewer never sees the owner token (public browser only).

## Tests

`bun run test` is currently broken at the scaffold level (vitest + cloudflare vite-plugin environment mismatch). Use `bun run typecheck` + `bun run check` + `bun run build` as the green-light trio before PRs.

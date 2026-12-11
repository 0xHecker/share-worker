import { createServerFn } from "@tanstack/react-start";
import { getCookie, setCookie } from "@tanstack/react-start/server";
import { z } from "zod";
import type {
	PublicExportResponse,
	PublicShareResponse,
	ShareSnapshotV1,
} from "./types";

function resolveShareApiBase(): string {
	try {
		const env = (globalThis as any).process?.env;
		if (env?.SHARE_API_BASE) return env.SHARE_API_BASE;
	} catch {}
	try {
		const meta = (import.meta as any).env;
		if (meta?.VITE_SHARE_API_BASE) return meta.VITE_SHARE_API_BASE;
	} catch {}
	return "https://share-worker.shanmukh6789op.workers.dev";
}

const SHARE_API_BASE = resolveShareApiBase();
const VIEWER_COOKIE = "__Host-vs-share-viewer";

export const PUBLIC_ID_REGEX = /^pub_[A-Za-z0-9_-]+$/;
export const PUBLIC_SECRET_REGEX = /^sec_[A-Za-z0-9_-]+$/;

const publicIdInput = z.object({
	publicId: z.string().regex(PUBLIC_ID_REGEX),
	publicSecret: z.string().regex(PUBLIC_SECRET_REGEX),
});

const parseSecretPair = (
	secretValue: string,
): {
	publicId: string;
	publicSecret: string;
} | null => {
	const trimmed = secretValue.trim();
	const dot = trimmed.indexOf(".");
	if (dot === -1) return null;
	const publicId = trimmed.slice(0, dot);
	const publicSecret = trimmed.slice(dot + 1);
	const parsed = publicIdInput.safeParse({ publicId, publicSecret });
	return parsed.success ? parsed.data : null;
};

const fetchShareJson = async (
	publicId: string,
	publicSecret: string,
	kind: "public" | "export",
	pin?: string,
): Promise<Response> => {
	const pair = `${publicId}.${publicSecret}`;
	const path = `/v1/public-shares/${pair}${kind === "export" ? "/export.json" : ""}`;
	const headers: Record<string, string> = { accept: "application/json" };
	if (pin) headers["x-share-pin"] = pin;
	const viewer = getCookie(VIEWER_COOKIE);
	if (viewer) headers["x-vs-share-viewer"] = viewer;
	return fetchWorker(new Request(`${SHARE_API_BASE}${path}`, { headers }));
};

async function fetchWorker(request: Request) {
	// Prefer the worker-to-worker service binding: a plain fetch to the worker's
	// public hostname is unreliable from inside another Worker on the same
	// account. Fall back to global fetch (dev / when the binding is absent).
	try {
		const mod = await import("cloudflare:workers");
		const binding = (
			mod as { env?: { SHARE_WORKER?: { fetch: typeof fetch } } }
		).env?.SHARE_WORKER;
		if (binding) return binding.fetch(request);
	} catch {
		// `cloudflare:workers` is unavailable outside the Workers runtime.
	}
	return fetch(request);
}

export const moderateShare = createServerFn({ method: "POST" })
	.validator(z.object({
		secretPair: z.string().max(240),
		pin: z.string().max(32).optional(),
		action: z.union([
			z.enum(["block", "unblock"]),
			z.object({
				target: z.enum(["content", "publisher"]),
				reason: z.enum(["sexual-content", "violence", "harassment", "privacy", "other"]),
				version: z.number().int().positive(),
			}),
		]),
	}))
	.handler(async ({ data }) => {
		const pair = parseSecretPair(data.secretPair);
		if (!pair) return { error: "This link doesn't exist." };
		const viewer = getCookie(VIEWER_COOKIE) || crypto.randomUUID();
		const action = typeof data.action === "string" ? data.action : "report";
		const headers = new Headers({ "x-vs-share-viewer": viewer, "content-type": "application/json" });
		if (data.pin) headers.set("x-share-pin", data.pin);
		const response = await fetchWorker(new Request(`${SHARE_API_BASE}/v1/public-shares/${pair.publicId}.${pair.publicSecret}/${action}`, {
			method: "POST",
			headers,
			body: typeof data.action === "string" ? undefined : JSON.stringify(data.action),
		}));
		if (!response.ok) {
			const body = await response.json().catch(() => null) as { message?: string } | null;
			return { error: response.status < 500 && body?.message ? body.message : "Couldn't update this link. Try again." };
		}
		setCookie(VIEWER_COOKIE, viewer, { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: 31_536_000 });
		return { ok: true };
	});

export const getPublicShare = createServerFn({ method: "GET" })
	.validator(
		z
			.object({
				publicId: z.string().regex(PUBLIC_ID_REGEX),
				publicSecret: z.string().regex(PUBLIC_SECRET_REGEX),
				pin: z.string().optional(),
			})
			.or(
				z.object({
					secretPair: z.string(),
					pin: z.string().optional(),
				}),
			)
			.transform((value) => {
				if ("publicId" in value) return value;
				const parsed = parseSecretPair(value.secretPair);
				if (!parsed) {
					throw new Error("Invalid share secret pair.");
				}
				return { ...parsed, pin: value.pin };
			}),
	)
	.handler(async ({ data }) => {
		try {
			const response = await fetchShareJson(
				data.publicId,
				data.publicSecret,
				"public",
				data.pin,
			);
			if (response.status === 401) {
				const result: PublicShareResponse = { status: "pin_required" };
				return result;
			}
			if (response.status === 403) {
				const error = await response.json().then((body) => (body as { error?: string }).error, () => undefined);
				if (error === "PUBLISHER_BLOCKED") return { status: "blocked" } satisfies PublicShareResponse;
				const result: PublicShareResponse = {
					status: "pin_invalid",
					error: "PIN_INVALID",
				};
				return result;
			}
			if (response.status === 410) {
				// Expired and revoked links both answer 410; the code says which.
				const code = await response
					.json()
					.then((body) => (body as { error?: string }).error, () => undefined);
				const result: PublicShareResponse = {
					status: "revoked",
					error: code === "SHARE_EXPIRED" ? "SHARE_EXPIRED" : "SHARE_REVOKED",
				};
				return result;
			}
			if (response.status === 404) {
				const result: PublicShareResponse = {
					status: "not_found",
					error: "SHARE_NOT_FOUND",
				};
				return result;
			}
			if (!response.ok) {
				const result: PublicShareResponse = {
					status: "not_found",
					error: `Unexpected response ${response.status}.`,
				};
				return result;
			}
			const payload = (await response.json()) as {
				status?: string;
				snapshot?: unknown;
			};
			// A 200 with a snapshot is an active share; tolerate responses that
			// omit the explicit status discriminator.
			if (payload && payload.snapshot && !payload.status) {
				return {
					status: "active",
					...payload,
				} as unknown as PublicShareResponse;
			}
			return payload as unknown as PublicShareResponse;
		} catch (error) {
			console.error("[getPublicShare] failed", error);
			const result: PublicShareResponse = {
				status: "not_found",
				error: error instanceof Error ? error.message : "Failed to load share.",
			};
			return result;
		}
	});

export const getPublicExport = createServerFn({ method: "GET" })
	.validator(
		z.string().transform((value) => {
			const parsed = parseSecretPair(value);
			if (!parsed) throw new Error("Invalid export token.");
			return parsed;
		}),
	)
	.handler(async ({ data }) => {
		const response = await fetchShareJson(
			data.publicId,
			data.publicSecret,
			"export",
		);
		if (!response.ok) throw new Error(`Export failed (${response.status}).`);
		return (await response.json()) as PublicExportResponse;
	});

export type { ShareSnapshotV1 };

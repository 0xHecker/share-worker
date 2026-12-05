import { createServerFn } from "@tanstack/react-start";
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
	return "https://share-worker.watermelons.workers.dev";
}

const SHARE_API_BASE = resolveShareApiBase();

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
	const path =
		kind === "export" ? "/v1/public-shares/export.json" : "/v1/public-shares";
	const headers: Record<string, string> = { accept: "application/json" };
	if (pin) headers["x-share-pin"] = pin;
	const request = new Request(`${SHARE_API_BASE}${path}/${pair}`, { headers });
	// Prefer the worker-to-worker service binding: a plain fetch to the worker's
	// public hostname is unreliable from inside another Worker on the same
	// account. Fall back to global fetch (dev / when the binding is absent).
	try {
		const mod = await import("cloudflare:workers");
		const binding = (mod as { env?: { SHARE_WORKER?: { fetch: typeof fetch } } }).env
			?.SHARE_WORKER;
		if (binding) return binding.fetch(request);
	} catch {
		// `cloudflare:workers` is unavailable outside the Workers runtime.
	}
	return fetch(request);
};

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
				return { status: "active", ...payload } as unknown as PublicShareResponse;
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

import { HttpError, isHttpError } from './errors';

export function corsHeaders(env: Env): HeadersInit {
	return {
		'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*',
		'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-VS-Share-Viewer, X-Share-Pin',
		'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
	};
}

export function jsonResponse(env: Env, data: unknown, init: ResponseInit = {}): Response {
	const headers = new Headers(init.headers);
	headers.set('Content-Type', 'application/json');
	for (const [key, value] of Object.entries(corsHeaders(env))) {
		headers.set(key, value);
	}
	return new Response(JSON.stringify(data), { ...init, headers });
}

export function emptyOptionsResponse(env: Env): Response {
	return new Response(null, { status: 204, headers: corsHeaders(env) });
}

export function errorResponse(env: Env, error: unknown): Response {
	if (isHttpError(error)) {
		return jsonResponse(
			env,
			{
				error: error.code,
				message: error.message,
				...(error.detail === undefined ? {} : { detail: error.detail }),
			},
			{ status: error.status, headers: { 'Cache-Control': 'no-store' } }
		);
	}
	const message = error instanceof Error ? error.message : String(error);
	console.error('Unhandled share worker error:', error);
	return jsonResponse(env, { error: 'INTERNAL_ERROR', message }, { status: 500 });
}

export async function readJsonBody<T>(request: Request, maxBytes: number): Promise<T> {
	const length = Number(request.headers.get('content-length') || 0);
	if (Number.isFinite(length) && length > maxBytes) {
		throw new HttpError(413, 'SNAPSHOT_TOO_LARGE', 'Request body exceeds configured limit.');
	}

	const text = await request.text();
	if (new TextEncoder().encode(text).byteLength > maxBytes) {
		throw new HttpError(413, 'SNAPSHOT_TOO_LARGE', 'Request body exceeds configured limit.');
	}
	try {
		return JSON.parse(text) as T;
	} catch {
		throw new HttpError(400, 'INVALID_JSON', 'Request body must be valid JSON.');
	}
}

export function requireMethod(request: Request, method: string): void {
	if (request.method !== method) {
		throw new HttpError(405, 'METHOD_NOT_ALLOWED', `Use ${method}.`);
	}
}

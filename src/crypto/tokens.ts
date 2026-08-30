import { HttpError } from '../http/errors';

const textEncoder = new TextEncoder();

export function requireSecret(env: Env, key: 'SHARE_TOKEN_PEPPER' | 'SHARE_VIEWER_PEPPER'): string {
	const value = env[key];
	if (!value || value.trim().length < 16) {
		throw new HttpError(500, 'SERVER_SECRET_MISSING', `${key} must be configured as a secret.`);
	}
	return value;
}

export function randomToken(prefix: string, bytes = 24): string {
	const buffer = new Uint8Array(bytes);
	crypto.getRandomValues(buffer);
	return `${prefix}_${base64Url(buffer)}`;
}

export async function sha256Hex(value: string): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(value));
	return hex(new Uint8Array(digest));
}

export async function hmacHex(value: string, secret: string): Promise<string> {
	const key = await crypto.subtle.importKey(
		'raw',
		textEncoder.encode(secret),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['sign']
	);
	const signature = await crypto.subtle.sign('HMAC', key, textEncoder.encode(value));
	return hex(new Uint8Array(signature));
}

export function timingSafeEqual(a: string, b: string): boolean {
	if (a.length !== b.length) return false;
	let mismatch = 0;
	for (let i = 0; i < a.length; i++) {
		mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
	}
	return mismatch === 0;
}

// PBKDF2 hash for a low-entropy viewer PIN. Salt is per-share; pepper is a secret.
export async function derivePinHash(pin: string, saltHex: string, pepper: string): Promise<string> {
	const keyMaterial = await crypto.subtle.importKey('raw', textEncoder.encode(pin), 'PBKDF2', false, ['deriveBits']);
	const bits = await crypto.subtle.deriveBits(
		{ name: 'PBKDF2', salt: textEncoder.encode(`${saltHex}:${pepper}`), iterations: 100_000, hash: 'SHA-256' },
		keyMaterial,
		256
	);
	return hex(new Uint8Array(bits));
}

export function tokenHint(token: string): string {
	const clean = token.trim();
	return clean.slice(-6);
}

function base64Url(bytes: Uint8Array): string {
	let binary = '';
	for (const byte of bytes) binary += String.fromCharCode(byte);
	return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function hex(bytes: Uint8Array): string {
	return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

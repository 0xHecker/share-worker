const CONSONANTS = 'bcdfghjklmnpqrstvwxyz';
const VOWELS = 'aeiou';
const SYLLABLE_COUNT = 6;
const NUMBER_SPACE = 1000;
const RANDOM_ID_ATTEMPTS = 8;

export const OWNER_ID_MIN_POSSIBILITIES = 10_000_000n;
export const OWNER_ID_POSSIBILITIES =
	BigInt(CONSONANTS.length * VOWELS.length) ** BigInt(SYLLABLE_COUNT) * BigInt(NUMBER_SPACE);
export const OWNER_ID_COLLISION_RETRIES = RANDOM_ID_ATTEMPTS;

export function generateOwnerId(): string {
	let letters = '';
	for (let i = 0; i < SYLLABLE_COUNT; i++) {
		letters += CONSONANTS[randomIndex(CONSONANTS.length)];
		letters += VOWELS[randomIndex(VOWELS.length)];
	}
	return `${letters}${randomNumericSuffix()}`;
}

export function isOwnerIdFormat(value: unknown): value is string {
	return typeof value === 'string' && /^[a-z]{12}\d{3}$/.test(value);
}

function randomNumericSuffix(): string {
	const value = randomInt(NUMBER_SPACE);
	return value.toString().padStart(3, '0');
}


function randomIndex(size: number): number {
	return randomInt(size);
}

function randomInt(size: number): number {
	const max = 65536 - (65536 % size);
	const buffer = new Uint16Array(1);
	do {
		crypto.getRandomValues(buffer);
	} while (buffer[0] >= max);
	return buffer[0] % size;
}

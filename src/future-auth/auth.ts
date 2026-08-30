import { betterAuth } from 'better-auth';
import { emailOTP } from 'better-auth/plugins';
import { agentAuth } from '@better-auth/agent-auth';
import { checkout, polar, portal, usage, webhooks } from '@polar-sh/better-auth';
import { Polar } from '@polar-sh/sdk';

type AuthEnv = Env & {
	AUTH_DB?: D1Database;
	BETTER_AUTH_BASE_URL?: string;
	BETTER_AUTH_SECRET?: string;
	GOOGLE_CLIENT_ID?: string;
	GOOGLE_CLIENT_SECRET?: string;
	GITHUB_CLIENT_ID?: string;
	GITHUB_CLIENT_SECRET?: string;
	DISCORD_CLIENT_ID?: string;
	DISCORD_CLIENT_SECRET?: string;
	EMAIL_OTP_WEBHOOK_URL?: string;
	EMAIL_OTP_WEBHOOK_TOKEN?: string;
	POLAR_ACCESS_TOKEN?: string;
	POLAR_WEBHOOK_SECRET?: string;
	POLAR_SERVER?: 'sandbox' | 'production';
	POLAR_PRODUCT_MONTHLY_ID?: string;
	POLAR_PRODUCT_YEARLY_ID?: string;
	POLAR_PRODUCT_LIFETIME_ID?: string;
};

export const BILLING_PLANS = {
	monthly: { slug: 'monthly', label: 'Monthly', priceUsd: 5 },
	yearly: { slug: 'yearly', label: 'Yearly', priceUsd: 49 },
	lifetime: { slug: 'lifetime', label: 'Lifetime', priceUsd: 89 },
} as const;

export function createFutureAuth(env: AuthEnv) {
	assertFutureAuthEnv(env);
	const plugins: any[] = [
		emailOTP({
			overrideDefaultEmailVerification: true,
			async sendVerificationOTP({ email, otp, type }) {
				await sendEmailOtp(env, { email, otp, type });
			},
		}),
		agentAuth({
			providerName: 'VibeSearch',
			providerDescription: 'VibeSearch share and export API.',
			modes: ['delegated'],
			capabilities: [],
			async onExecute({ capability }) {
				throw new Error(`Capability not enabled yet: ${capability}`);
			},
		}),
	];

	const polarPlugin = createPolarPlugin(env);
	if (polarPlugin) plugins.push(polarPlugin);

	return betterAuth({
		baseURL: env.BETTER_AUTH_BASE_URL,
		secret: env.BETTER_AUTH_SECRET,
		database: env.AUTH_DB || env.DB,
		emailAndPassword: {
			enabled: false,
		},
		socialProviders: socialProviders(env),
		plugins,
	});
}

function socialProviders(env: AuthEnv) {
	return {
		...(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
			? {
					google: {
						clientId: env.GOOGLE_CLIENT_ID,
						clientSecret: env.GOOGLE_CLIENT_SECRET,
					},
				}
			: {}),
		...(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET
			? {
					github: {
						clientId: env.GITHUB_CLIENT_ID,
						clientSecret: env.GITHUB_CLIENT_SECRET,
					},
				}
			: {}),
		...(env.DISCORD_CLIENT_ID && env.DISCORD_CLIENT_SECRET
			? {
					discord: {
						clientId: env.DISCORD_CLIENT_ID,
						clientSecret: env.DISCORD_CLIENT_SECRET,
					},
				}
			: {}),
	};
}

function createPolarPlugin(env: AuthEnv): ReturnType<typeof polar> | null {
	if (!env.POLAR_ACCESS_TOKEN) return null;
	const client = new Polar({
		accessToken: env.POLAR_ACCESS_TOKEN,
		server: env.POLAR_SERVER === 'production' ? 'production' : 'sandbox',
	});

	const products = [
		product(env.POLAR_PRODUCT_MONTHLY_ID, BILLING_PLANS.monthly.slug),
		product(env.POLAR_PRODUCT_YEARLY_ID, BILLING_PLANS.yearly.slug),
		product(env.POLAR_PRODUCT_LIFETIME_ID, BILLING_PLANS.lifetime.slug),
	].filter((entry): entry is { productId: string; slug: string } => entry !== null);

	return polar({
		client,
		createCustomerOnSignUp: true,
		use: [
			checkout({
				products,
				successUrl: '/billing/success?checkout_id={CHECKOUT_ID}',
				authenticatedUsersOnly: true,
			}),
			portal(),
			usage(),
			...(env.POLAR_WEBHOOK_SECRET ? [webhooks({ secret: env.POLAR_WEBHOOK_SECRET })] : []),
		],
	});
}

function product(productId: string | undefined, slug: string): { productId: string; slug: string } | null {
	const value = productId?.trim();
	return value ? { productId: value, slug } : null;
}

async function sendEmailOtp(
	env: AuthEnv,
	payload: { email: string; otp: string; type: string }
): Promise<void> {
	if (!env.EMAIL_OTP_WEBHOOK_URL) {
		throw new Error('EMAIL_OTP_WEBHOOK_URL must be configured before Email OTP auth is mounted.');
	}
	const response = await fetch(env.EMAIL_OTP_WEBHOOK_URL, {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json',
			...(env.EMAIL_OTP_WEBHOOK_TOKEN ? { Authorization: `Bearer ${env.EMAIL_OTP_WEBHOOK_TOKEN}` } : {}),
		},
		body: JSON.stringify(payload),
	});
	if (!response.ok) throw new Error(`EMAIL_OTP_SEND_FAILED_${response.status}`);
}

function assertFutureAuthEnv(env: AuthEnv): void {
	if (!env.BETTER_AUTH_SECRET) throw new Error('BETTER_AUTH_SECRET missing.');
	if (!env.BETTER_AUTH_BASE_URL) throw new Error('BETTER_AUTH_BASE_URL missing.');
	if (!env.AUTH_DB && !env.DB) throw new Error('AUTH_DB or DB binding missing.');
}

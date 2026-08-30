declare global {
	interface Env {
		DB: D1Database;
		R2: R2Bucket;
		SHARE_TOKEN_PEPPER?: string;
		SHARE_VIEWER_PEPPER?: string;
		PUBLIC_SHARE_BASE_URL?: string;
		ALLOWED_ORIGIN?: string;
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
	}
}

export {};

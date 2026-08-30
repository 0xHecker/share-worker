# Future Auth + Payments Setup

Current production flow stays free. This worker does not mount Better Auth yet.

Ready scaffold:

- Better Auth social login: Google, GitHub, Discord
- Email OTP via webhook sender
- Agent Auth provider scaffold
- Polar checkout/portal/usage/webhooks scaffold
- Plans: monthly `$5 + tax`, yearly `$49 + tax`, lifetime `$89 + tax`

## Secrets

Set only when enabling auth routes:

```bash
bunx wrangler secret put BETTER_AUTH_SECRET
bunx wrangler secret put GOOGLE_CLIENT_ID
bunx wrangler secret put GOOGLE_CLIENT_SECRET
bunx wrangler secret put GITHUB_CLIENT_ID
bunx wrangler secret put GITHUB_CLIENT_SECRET
bunx wrangler secret put DISCORD_CLIENT_ID
bunx wrangler secret put DISCORD_CLIENT_SECRET
bunx wrangler secret put EMAIL_OTP_WEBHOOK_URL
bunx wrangler secret put EMAIL_OTP_WEBHOOK_TOKEN
bunx wrangler secret put POLAR_ACCESS_TOKEN
bunx wrangler secret put POLAR_WEBHOOK_SECRET
bunx wrangler secret put POLAR_PRODUCT_MONTHLY_ID
bunx wrangler secret put POLAR_PRODUCT_YEARLY_ID
bunx wrangler secret put POLAR_PRODUCT_LIFETIME_ID
```

Non-secret vars when mounting:

```jsonc
{
  "BETTER_AUTH_BASE_URL": "https://share-worker.watermelons.workers.dev/api/auth",
  "POLAR_SERVER": "sandbox"
}
```

Use `POLAR_SERVER=production` only after products/webhooks are live.

## Database

Before mounting auth routes:

1. Create a separate D1 DB for auth, or bind `AUTH_DB` to an existing migrated auth DB.
2. Run Better Auth schema generation/migrations for:
   - core Better Auth tables
   - Email OTP plugin tables
   - Agent Auth plugin tables
   - Polar plugin tables

Do not point live auth at `vibesearch-shares` until those auth tables exist.

## OAuth Callback URLs

Add Better Auth callback URLs in provider dashboards after auth route is mounted:

```text
https://share-worker.watermelons.workers.dev/api/auth/callback/google
https://share-worker.watermelons.workers.dev/api/auth/callback/github
https://share-worker.watermelons.workers.dev/api/auth/callback/discord
```

## Code

Scaffold lives at:

```text
src/future-auth/auth.ts
```

Mount later by routing `/api/auth/*` to:

```ts
const auth = createFutureAuth(env);
return auth.handler(request);
```

Do this only after DB migration + secrets exist.

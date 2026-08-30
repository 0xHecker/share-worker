# Vibe Search Share Worker

Backend for revokable public share permalinks.

Separate Worker. Same Cloudflare account. Same `vibesearch` R2 bucket. D1 stores owners, share registry, revocation state, item summaries, view counts, unique IP-hash viewers. R2 stores immutable snapshot JSON under `shares/`.

Future Better Auth + Polar scaffold exists but is not mounted. Current product remains free. Setup guide: [`docs/auth-payments-setup.md`](docs/auth-payments-setup.md).

## Setup

```bash
bun install
bunx wrangler d1 migrations apply vibesearch-shares --remote
openssl rand -hex 32 | bunx wrangler secret put SHARE_TOKEN_PEPPER
openssl rand -hex 32 | bunx wrangler secret put SHARE_VIEWER_PEPPER
bunx wrangler deploy
```

Optional:

```bash
bunx wrangler secret put ALLOWED_ORIGIN
```

`wrangler.jsonc` contains no secrets. Keep `.dev.vars`, `.env*`, real tokens, peppers out of git.

## Local Test

Uses Cloudflare Vitest Pool Workers, backed by Miniflare.

```bash
bunx vitest --run
bunx tsc --noEmit
```

## Owner Token

Frontend should create token before first share:

```ts
const bytes = new Uint8Array(32);
crypto.getRandomValues(bytes);
const ownerToken = `vshr_owner_${btoa(String.fromCharCode(...bytes))
  .replace(/\+/g, "-")
  .replace(/\//g, "_")
  .replace(/=+$/g, "")}`;
```

Store raw owner token in `chrome.storage.local`, not RxDB. Backend stores HMAC hash only.

## Endpoints

Base:

```text
https://share-worker.watermelons.workers.dev
```

### Register Owner

```http
POST /v1/share-owners
Content-Type: application/json
```

```json
{ "clientGeneratedToken": "vshr_owner_..." }
```

Returns:

```json
{ "ownerId": "mavirotazelu124", "tokenHint": "abc123", "createdAt": 1782000000000 }
```

`ownerId` is a generated, lowercase, case-insensitive display id: 12 readable letters + 3 digits. Namespace is far above 10M possibilities. It is not a secret.

### Create Share

```http
POST /v1/shares
Authorization: Bearer <ownerToken>
Content-Type: application/json
```

```json
{
  "title": "Research tabs",
  "sourceKind": "folders",
  "sourceIds": ["folder-1"],
  "snapshot": {
    "schemaVersion": 1,
    "title": "Research tabs",
    "createdAt": 1782000000000,
    "source": { "kind": "folders", "ids": ["folder-1"] },
    "spaces": [],
    "folders": [],
    "items": [],
    "tags": [],
    "itemTags": [],
    "warnings": []
  }
}
```

Returns:

```json
{
  "shareId": "shr_...",
  "publicUrl": "https://share-worker.watermelons.workers.dev/s/pub_....sec_...",
  "publicId": "pub_...",
  "version": 1,
  "itemCount": 12,
  "folderCount": 1,
  "createdAt": 1782000000000
}
```

### List My Shares

```http
GET /v1/shares
Authorization: Bearer <ownerToken>
```

Returns share summaries + view counts. Public secret is not returned after create.

### Share Detail

```http
GET /v1/shares/{shareId}
Authorization: Bearer <ownerToken>
```

Returns:

- share summary
- latest snapshot
- item summaries
- total views
- unique viewers
- daily rollups

### Update Share Snapshot

Same public URL, new immutable version.

```http
PUT /v1/shares/{shareId}/snapshot
Authorization: Bearer <ownerToken>
Content-Type: application/json
```

```json
{ "snapshot": { "schemaVersion": 1 } }
```

### Revoke Share

```http
POST /v1/shares/{shareId}/revoke
Authorization: Bearer <ownerToken>
```

Public URL returns `410 SHARE_REVOKED` after revoke.

### Public View

```http
GET /s/{publicId}.{publicSecret}
GET /v1/public-shares/{publicId}.{publicSecret}
```

Returns active share snapshot. Also increments:

- `totalViews`
- unique viewers by HMAC(IP)
- daily rollups

Analytics write runs in `ctx.waitUntil`, so view response stays fast.

### Public JSON Export

```http
GET /s/{publicId}.{publicSecret}.json
GET /v1/public-shares/{publicId}.{publicSecret}/export.json
```

Returns the raw snapshot as downloadable JSON.

## Snapshot Rules

Backend rejects snapshots containing private/local fields:

- `opfsPath`
- `passwordHash`, salts, recovery fields
- folder `encryptionKey`
- `userId`
- vector fields
- sync dirty/server fields
- OCR source hash/model/error

OPFS media must be promoted to R2 first. If promotion fails, omit media entry and add warning.

## Deployed

Worker:

```text
https://share-worker.watermelons.workers.dev
```

D1:

```text
vibesearch-shares
```

R2:

```text
vibesearch
```

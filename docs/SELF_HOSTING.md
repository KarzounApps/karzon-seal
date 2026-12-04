# Self-Hosting, Deployment, Key Rotation & Rollback Guide

Karzoun Seal requires no databases, KV namespaces, object storage, or external APIs. The public instance is [https://seal.karzoun.app](https://seal.karzoun.app). You can deploy your own copy to **Cloudflare Workers** under a single origin or run it anywhere using **Docker**.

---

## Option 1: Deploy to Cloudflare Workers (Recommended)

### 1. Prerequisites & Authentication

Install dependencies and authenticate Wrangler with your Cloudflare account:

```bash
pnpm install
pnpm exec wrangler login
```

### 2. Generate and Configure Your Master Encryption Key

Generate a cryptographically secure 256-bit (32-byte) Base64URL key:

```bash
pnpm run generate:key
```

Store the generated key exclusively in Cloudflare Worker Secrets (never put it in `wrangler.jsonc` or git):

```bash
pnpm exec wrangler secret put MASTER_ENCRYPTION_KEY
```

### 3. Optional Customizations

Review `wrangler.jsonc` before deploying:

- `name`: Your Worker name (default `karzon-seal`).
- `vars.MAX_SECRET_BYTES`: Maximum UTF-8 secret byte limit (default `"2048"`, allowed range `64`–`16384`).
- `vars.ACTIVE_KEY_ID`: Active key identifier embedded in tokens (default `"k1"`).
- Custom domains or routes can be added using Cloudflare's `routes` configuration in `wrangler.jsonc` or via the Cloudflare Dashboard (**Workers & Pages -> Settings -> Domains & Routes**).

### 4. Build & Deploy

```bash
pnpm run deploy
```

Verify the live deployment using the non-sensitive health endpoint:

```bash
curl -sS https://your-domain.example/api/health
# Expected: {"status":"ok","maxSecretBytes":2048}
```

---

## Zero-Downtime Encryption Key Rotation

Karzoun Seal embeds a short key identifier (`kid`) in every versioned token header so you can rotate keys without invalidating active links (maximum link lifetime is 24 hours).

### Step 1: Generate a New Key

```bash
pnpm run generate:key
```

### Step 2: Publish the Keyring Secret (`ENCRYPTION_KEYS`)

Create a JSON object containing both the **new** key (`k2`) and the **previous** key (`k1`), and upload it to Cloudflare Worker Secrets:

```bash
pnpm exec wrangler secret put ENCRYPTION_KEYS
# Paste JSON when prompted, for example:
# {"k2":"<NEW_256_BIT_KEY>","k1":"<PREVIOUS_256_BIT_KEY>"}
```

Update `ACTIVE_KEY_ID` in `wrangler.jsonc` from `"k1"` to `"k2"`, remove the legacy single-key secret if transitioning fully to `ENCRYPTION_KEYS` (`pnpm exec wrangler secret delete MASTER_ENCRYPTION_KEY`), and redeploy:

```bash
pnpm run deploy
```

During this transition window, all newly sealed links use `k2`, while unexpired links sealed with `k1` continue to decrypt seamlessly.

### Step 3: Retire the Old Key

Because maximum link expiration is **24 hours**, wait at least 24 hours (plus a brief safety margin, e.g., 25 hours) and then update `ENCRYPTION_KEYS` to contain only `k2`:

```bash
pnpm exec wrangler secret put ENCRYPTION_KEYS
# Paste: {"k2":"<NEW_256_BIT_KEY>"}
```

In the event of a suspected **key compromise**, skip the 24-hour waiting period and immediately replace the keyring with a freshly generated key so all tokens sealed with the compromised key are rejected instantly.

---

## Option 2: Stateless Docker Self-Hosting

The included `Dockerfile` builds the frontend (`dist/client`) and bundles the exact same Worker handler (`dist/server/handler.mjs`) into a minimal, read-only, non-root `node:22-alpine` container.

```bash
export MASTER_ENCRYPTION_KEY="$(pnpm run generate:key)"
docker compose up --build -d
```

Check health:

```bash
curl -sS http://127.0.0.1:8787/api/health
```

In production, place the Docker container behind a TLS-terminating reverse proxy (Caddy, Nginx, or Traefik) that forwards `Host` and `X-Forwarded-Proto: https` headers and applies IP rate limiting to `/api/seal` and `/api/unseal`. Never enable proxy request-body logging on `/api/*`.

---

## Rollback Procedures

### Cloudflare Workers Rollback

Cloudflare Workers automatically keeps previous deployment versions. To roll back immediately to the previous known-good version:

```bash
pnpm exec wrangler deployments list
pnpm exec wrangler rollback
```

Note that `wrangler rollback` reverts Worker code and non-secret `vars`; secrets remain intact unless explicitly modified. If rolling back across a key rotation boundary, ensure `ENCRYPTION_KEYS` still contains the `ACTIVE_KEY_ID` expected by the rolled-back deployment.

### Docker Rollback

Tag production images by commit SHA or semantic version (`karzon-seal:1.0.0`) and switch your compose or orchestrator manifest back to the previous immutable image tag, then restart the stateless container. No database migrations or state rollbacks are ever required.

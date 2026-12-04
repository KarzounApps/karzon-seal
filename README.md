# Karzoun Seal

**Stateless, open-source secret sharing through encrypted, self-contained, expiring links.**

Built by **[Karzoun Chat](https://karzoun.com)** as a safer, zero-storage alternative to sending passwords, API keys, access tokens, and credentials through chat or email.

**Live:** [https://seal.karzoun.app](https://seal.karzoun.app) · **Source:** [github.com/KarzounApps/karzon-seal](https://github.com/KarzounApps/karzon-seal)

[العربية (README.ar.md)](./README.ar.md) · [Architecture](./docs/ARCHITECTURE.md) · [Threat Model](./docs/THREAT_MODEL.md) · [Self-Hosting & Key Rotation](./docs/SELF_HOSTING.md) · [Security Policy](./SECURITY.md)

---

## Screenshots

| Create Secret (Light — English)                                   | File Import (Light — Arabic RTL)                                |
| ----------------------------------------------------------------- | --------------------------------------------------------------- |
| ![Create Secret Light Mode](./docs/screenshots/home-en-light.png) | ![File Import Arabic RTL](./docs/screenshots/home-ar-light.png) |

| Revealed Secret & File Download (Dark Mode)                         |
| ------------------------------------------------------------------- |
| ![Revealed Secret Dark Mode](./docs/screenshots/reveal-en-dark.png) |

---

## Key Features

- **100% Stateless Architecture**: No database, no Redis, no Cloudflare KV, D1, R2, or Durable Objects, no user accounts, no sessions, and no background cleanup jobs.
- **Authenticated Encryption**: Uses the native **Web Crypto API** with **AES-256-GCM** and a fresh 96-bit cryptographically secure random nonce for every secret.
- **Tamper-Evident, Versioned Tokens**: Token version, key identifier (`kid`), and nonce are authenticated via GCM Additional Authenticated Data (AAD), while the expiration timestamp is encrypted inside the ciphertext and strictly enforced by server time.
- **Zero-Downtime Key Rotation**: Supports multi-key keyrings so newly sealed tokens use the active key while unexpired tokens sealed with previous keys continue to decrypt cleanly.
- **Fragment-Based Sharing URLs**: Encrypted tokens are placed inside the URL fragment (`/#/secret/ENCRYPTED_TOKEN`) so browsers do not send them in HTTP GET requests or referrer headers.
- **Explicit Reveal Only**: Opening a link never automatically decrypts a secret; recipients explicitly click **Reveal Secret**, which sends a `POST /api/unseal` request.
- **Stateless Small Text-File Import**: Supports clicking or dragging small credential files (`.csv`, `.env`, `.txt`, `.json`, `.pem`, `.key`, etc. within `MAX_SECRET_BYTES`) directly in browser memory—avoiding clipboard exposure, rejecting binary files, encrypting the sanitized filename inside the `v2` AES-256-GCM token, and offering plaintext view/copy plus optional download upon reveal.
- **Minimal API Surface**: Only two core endpoints (`POST /api/seal` and `POST /api/unseal`) plus a minimal `GET /api/health` endpoint that exposes no sensitive data.
- **Strict Security Defaults**: Strict Content Security Policy (no `unsafe-inline`, no external fonts or scripts), `Cache-Control: no-store`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, same-origin enforcement, and zero secret logging.
- **Bilingual & Accessible**: Full English (LTR) and Arabic (RTL) support with automatic browser language detection, light/dark themes, and WCAG 2.2 AA practices.
- **Single-Origin Cloudflare Workers Deployment**: Serves both the React frontend and Worker API from the same origin, plus an optional stateless Docker image.

---

## Architecture Overview

```mermaid
sequenceDiagram
    autonumber
    actor Sender
    participant Browser as Frontend (React / Vite)
    participant Worker as Cloudflare Worker (Web Crypto API)
    actor Recipient

    Sender->>Browser: Enter secret + choose TTL (default 24h)
    Browser->>Worker: POST /api/seal { secret, ttlSeconds }
    Worker->>Worker: Generate 96-bit nonce & encrypt (AES-256-GCM + AAD)
    Worker-->>Browser: 200 OK { token, expiresAt } (Cache-Control: no-store)
    Browser-->>Sender: Display https://seal.karzoun.app/#/secret/TOKEN

    Sender-->>Recipient: Share link via chat or email
    Recipient->>Browser: Open link (token stays in URL fragment)
    Browser-->>Recipient: Show "Reveal Secret" button (no auto-decrypt)
    Recipient->>Browser: Click "Reveal Secret"
    Browser->>Worker: POST /api/unseal { token }
    Worker->>Worker: Verify AAD + AES-256-GCM tag + server clock < exp
    Worker-->>Browser: 200 OK { secret, expiresAt } (Cache-Control: no-store)
    Browser-->>Recipient: Render plaintext secret safely (never as HTML)
```

For full binary token format details and module boundaries, see [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md).

---

## Security & Privacy Transparency

Karzoun Seal intentionally avoids misleading privacy claims. Please understand its exact security boundaries:

- **Zero persistent user storage**: Karzoun Seal never persists secrets, tokens, or sharing history in databases, browser storage, or application logs.
- **Not end-to-end encrypted or zero-knowledge**: The server processes plaintext secrets briefly in memory during `POST /api/seal` and `POST /api/unseal`.
- **Bearer-link model & multi-read**: Anyone possessing a valid link can retrieve its secret before expiration, and links can be opened multiple times prior to expiration (single-use is intentionally excluded to keep the system completely stateless).
- **Expiration boundaries**: Expiration blocks future retrieval through the service but cannot erase information already viewed or copied by a recipient.
- **Master key protection**: If an encryption key is compromised, tokens sealed with that key can be decrypted. Store keys strictly in Cloudflare Worker Secrets and rotate them regularly.
- **Infrastructure metadata**: Hosting infrastructure (such as Cloudflare edge proxies or your reverse proxy) may process standard operational metadata such as IP addresses and TLS telemetry.
- **Audit status**: This open-source project includes automated cryptographic and security tests, but has **not** undergone an independent third-party security audit.

See [docs/THREAT_MODEL.md](./docs/THREAT_MODEL.md) for a complete analysis.

---

## Local Development

### Prerequisites

- **Node.js** `>= 22.0.0`
- **pnpm** `>= 9.0.0`

### Installation

```bash
git clone https://github.com/KarzounApps/karzon-seal.git
cd karzon-seal
pnpm install
```

### Generate a Local Master Encryption Key

```bash
pnpm run generate:key
```

Create a local `.dev.vars` file (gitignored) for Cloudflare Wrangler:

```ini
MASTER_ENCRYPTION_KEY=<paste-generated-256-bit-base64url-key>
ACTIVE_KEY_ID=k1
MAX_SECRET_BYTES=2048
```

### Run Locally

Build the frontend assets and start the local Cloudflare Worker runtime:

```bash
pnpm run build:web
pnpm run dev
```

For hot-reloading frontend development alongside the Worker API, run two terminals:

```bash
# Terminal 1: Cloudflare Worker API on http://127.0.0.1:8787
pnpm run dev:worker

# Terminal 2: Vite dev server on http://127.0.0.1:5173 (proxies /api to :8787)
pnpm run dev:web
```

---

## Configuration Options

| Variable                | Scope                                       | Default                                      | Description                                                                            |
| ----------------------- | ------------------------------------------- | -------------------------------------------- | -------------------------------------------------------------------------------------- |
| `MASTER_ENCRYPTION_KEY` | Worker Secret (required in single-key mode) | —                                            | 32-byte (256-bit) Base64URL-encoded AES-256-GCM master key.                            |
| `ACTIVE_KEY_ID`         | Worker Var                                  | `k1`                                         | Identifier (`1..32` chars, `[A-Za-z0-9_-]`) of the key used to seal new tokens.        |
| `ENCRYPTION_KEYS`       | Worker Secret (optional, key rotation mode) | —                                            | JSON object mapping key IDs to 256-bit Base64URL keys, e.g. `{"k2":"...","k1":"..."}`. |
| `MAX_SECRET_BYTES`      | Worker Var                                  | `2048`                                       | Maximum secret size in UTF-8 bytes (`64`–`16384`).                                     |
| `VITE_GITHUB_REPO_URL`  | Build-time Frontend Var                     | `https://github.com/KarzounApps/karzon-seal` | Repository URL displayed in the header and footer.                                     |
| `VITE_MAX_SECRET_BYTES` | Build-time Frontend Var                     | `2048`                                       | Initial client-side byte limit before `/api/health` syncs the server value.            |

Never expose encryption keys in `VITE_*` variables or commit them to source control.

---

## Deployment

### Cloudflare Workers (Recommended)

1. Authenticate with Cloudflare:
   ```bash
   pnpm exec wrangler login
   ```
2. Generate and store your production master key in Cloudflare Worker Secrets:
   ```bash
   pnpm run generate:key
   pnpm exec wrangler secret put MASTER_ENCRYPTION_KEY
   ```
3. Build and deploy both the frontend and API under a single origin:
   ```bash
   pnpm run deploy
   ```

### Docker Self-Hosting (Stateless)

```bash
export MASTER_ENCRYPTION_KEY="$(pnpm run generate:key)"
docker compose up --build -d
```

For key rotation procedures, Cloudflare WAF rate-limiting rules (without adding storage), and rollback instructions, read [docs/SELF_HOSTING.md](./docs/SELF_HOSTING.md).

---

## Testing & Verification

```bash
# Run formatting, linting, strict TypeScript typechecks, Vitest unit/security tests, and builds
pnpm run check

# Run Playwright end-to-end tests (build first)
pnpm run build
pnpm run test:e2e
```

---

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](./CONTRIBUTING.md) and our [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md) before opening a pull request.

## License

Licensed under the [MIT License](./LICENSE).

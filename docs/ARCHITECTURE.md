# Karzoun Seal Architecture

Karzoun Seal is designed around a single guiding constraint: **zero persistent user data storage**. Every secret, along with its server-enforced expiration timestamp, is encapsulated inside an authenticated, encrypted token carried in the sharing URL fragment. Because no state exists on the server, the application scales horizontally without databases, caches, coordination, or background cleanup jobs.

## System Topology

Both the React single-page application and the encryption API are deployed under a single origin via Cloudflare Workers with Static Assets (`wrangler.jsonc`). A thin Node.js Fetch adapter (`docker/server.mjs`) reuses the exact same `worker/handler.ts` entry point for stateless Docker self-hosting.

```mermaid
flowchart LR
    Client["Browser (React + Tailwind SPA)"]
    Edge["Cloudflare Worker / Node Adapter"]
    Static["Static Assets (dist/client)"]
    Crypto["Web Crypto API (AES-256-GCM)"]
    Secrets["Worker Secrets (Keyring)"]

    Client -->|"GET / (SPA + /theme-init.js)"| Edge
    Edge -->|"Apply CSP & Security Headers"| Static
    Client -->|"POST /api/seal or /api/unseal"| Edge
    Edge -->|"Import non-extractable CryptoKey"| Secrets
    Edge -->|"Encrypt / Decrypt + AAD"| Crypto
```

## Binary Token Specification (`v1` & `v2`)

Tokens are encoded as unpadded **Base64URL** (`[A-Za-z0-9_-]+`) with strict canonical decoding (trailing non-zero bits and non-URL-safe characters are rejected). Prior to Base64URL encoding, a `v1` token has the following binary structure:

| Offset        | Length (Bytes) | Field                                         | Authenticated via AAD | Encrypted |
| ------------- | -------------- | --------------------------------------------- | --------------------- | --------- |
| `0`           | `1`            | `version` (`0x01` or `0x02`)                  | Yes                   | No        |
| `1`           | `1`            | `kidLen` (`1..32`)                            | Yes                   | No        |
| `2`           | `kidLen`       | `kid` (UTF-8 key identifier)                  | Yes                   | No        |
| `2 + kidLen`  | `12`           | `iv` (96-bit CSPRNG nonce)                    | Yes                   | No        |
| `14 + kidLen` | `16 + N + 16`  | `AES-256-GCM(plaintext) \|\| 128-bit authTag` | Yes (GCM tag)         | Yes       |

Inside the AES-256-GCM ciphertext, the plaintext buffer has a compact fixed header followed by raw UTF-8 secret bytes:

| Offset | Length (Bytes)              | Field         | Description                                              |
| ------ | --------------------------- | ------------- | -------------------------------------------------------- |
| `0`    | `8`                         | `expiresAtMs` | Unsigned 64-bit big-endian Unix timestamp (milliseconds) |
| `8`    | `8`                         | `createdAtMs` | Unsigned 64-bit big-endian Unix timestamp (milliseconds) |
| `16`   | `N` (`1..MAX_SECRET_BYTES`) | `secretBytes` | UTF-8 encoded secret content                             |

When an optional sanitized filename is provided (e.g., from client-side small text-file import such as `aws_accessKeys.csv`), Karzoun Seal emits a `v2` (`0x02`) token whose encrypted plaintext inserts `filenameLen (1B) || filenameUtf8` between `createdAtMs` and `secretBytes`. Both the filename and content remain fully encrypted and authenticated inside AES-256-GCM, and `v1` tokens remain fully backward-compatible for unsealing.

Passing the entire unencrypted prefix (`version || kidLen || kid || iv`) as **Additional Authenticated Data (AAD)** guarantees that modifying the version byte, swapping the key identifier, or altering the nonce causes AES-GCM authentication to fail immediately before any plaintext is released.

## API Contract

| Endpoint      | Method         | Request Body                                                                                | Success Response                                                       | Error Codes                                     |
| ------------- | -------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ----------------------------------------------- |
| `/api/seal`   | `POST`         | `{ "secret": string, "ttlSeconds"?: 3600 \| 21600 \| 43200 \| 86400, "filename"?: string }` | `200 OK` `{ token, expiresAt, createdAt, ttlSeconds, maxSecretBytes }` | `400`, `403`, `405`, `413`, `415`, `500`        |
| `/api/unseal` | `POST`         | `{ "token": string }`                                                                       | `200 OK` `{ secret, expiresAt, createdAt, filename? }`                 | `400`, `403`, `405`, `410`, `413`, `415`, `500` |
| `/api/health` | `GET` / `HEAD` | None                                                                                        | `200 OK` `{ status: "ok", maxSecretBytes }`                            | `405`, `500`                                    |

All API responses return `Cache-Control: no-store, no-cache, must-revalidate`, `Pragma: no-cache`, `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex, nofollow, noarchive`, and the strict `Content-Security-Policy`. Any `GET` request to `/api/seal` or `/api/unseal` is rejected with `405 Method Not Allowed`.

## Module Structure

The Worker backend (`worker/`) has zero runtime npm dependencies and is split into focused modules: `config.ts` parses environment variables and validates 256-bit keyrings; `crypto.ts` implements Web Crypto AES-256-GCM sealing, unsealing, and Base64URL encoding; `security.ts` constructs security headers and enforces same-origin checks; `errors.ts` defines uniform, non-leaking API error payloads; and `handler.ts` coordinates bounded request streaming, schema validation, API routing, and static asset header injection.

The React frontend (`src/`) uses hash-based routing (`src/lib/router.ts`) so that `#/secret/<TOKEN>` never leaves the browser during page navigation. Secrets live exclusively in transient React component state, are cleared upon form submission or navigation, and are always rendered inside plain text nodes (`<pre><code>`) rather than HTML.

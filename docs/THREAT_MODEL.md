# Threat Model

This document outlines the assets protected by **Karzoun Seal**, the security boundaries of its stateless design, anticipated threats, implemented mitigations, and explicit non-goals.

## Assets & Trust Boundaries

The primary assets are the **plaintext secret** supplied by the sender, the **master encryption key(s)** held exclusively in server-side environment secrets, and the **integrity of expiration timestamps** embedded within tokens.

The trust boundary separates untrusted clients and networks from the trusted Cloudflare Worker (or self-hosted container) runtime. Plaintext secrets cross from the client to the server over HTTPS during `POST /api/seal` and return to the recipient over HTTPS during `POST /api/unseal`. Accordingly, **the operator and hosting runtime are trusted during those requests**; Karzoun Seal is **not** end-to-end encrypted or zero-knowledge.

## Threats & Mitigations

| Threat                                               | Mitigation in Karzoun Seal                                                                                                                                                                                                                                            |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Token tampering or expiration extension**          | `AES-256-GCM` authenticated encryption protects both ciphertext and the unencrypted header prefix (`version`, `kid`, `iv`) as AAD. Any single-bit alteration fails tag verification with a uniform `400 INVALID_TOKEN` response.                                     |
| **Nonce reuse under AES-GCM**                        | Every `sealSecret` invocation generates a fresh 96-bit nonce via `crypto.getRandomValues`. Regular key rotation limits total encryptions per key well below NIST SP 800-38D bounds.                                                                                  |
| **Token leakage in server access logs or referrers** | Tokens live strictly in URL fragments (`#/secret/TOKEN`), which browsers do not send in HTTP GET requests. `POST /api/unseal` sends tokens only in JSON bodies, `Referrer-Policy: no-referrer` is enforced, and `eslint` forbids `console.*` calls across `worker/`. |
| **Link preview bots triggering decryption**          | Opening a link renders a confirmation screen with an explicit **Reveal Secret** button. No decryption request is sent on page load.                                                                                                                                  |
| **Cross-site scripting (XSS) via malicious secrets** | Secrets are rendered exclusively as React text nodes inside `<pre><code>` elements (never `dangerouslySetInnerHTML`). A strict CSP (`default-src 'none'; script-src 'self'; object-src 'none'`) blocks inline scripts and external origins.                          |
| **Clickjacking & cross-origin API abuse**            | `X-Frame-Options: DENY` and CSP `frame-ancestors 'none'` prevent framing. Same-origin enforcement validates `Origin` and `Sec-Fetch-Site` headers and omits CORS allow headers.                                                                                      |
| **Denial of service via oversized payloads**         | Request streams are read with a strict byte ceiling before JSON parsing (`413 Payload Too Large`), and UTF-8 secret size defaults to a conservative `2048` bytes (2 KiB).                                                                                            |
| **Key inventory or oracle leakage**                  | Malformed tokens, unknown versions, retired key IDs, and GCM authentication failures all return the exact same `400 INVALID_TOKEN` payload.                                                                                                                          |
| **Browser cache & search engine exposure**           | API responses enforce `Cache-Control: no-store` and `X-Robots-Tag: noindex, nofollow, noarchive`. Reveal pages dynamically inject `<meta name="robots" content="noindex, nofollow, noarchive">`, and `robots.txt` disallows `/api/` and `/secret/`.                  |
| **Master key compromise**                            | Keys are stored exclusively in Cloudflare Worker Secrets (never bundled in frontend assets), imported as non-extractable `CryptoKey` objects, and support zero-downtime key rotation via `ENCRYPTION_KEYS` + `ACTIVE_KEY_ID`.                                        |

## Explicit Non-Goals & Residual Risks

Because Karzoun Seal intentionally stores zero user data, several behaviors are inherent trade-offs rather than bugs. First, **single-use ("burn after reading") links are excluded**; anyone holding a valid link can decrypt it multiple times until the server-enforced expiration time passes. Second, **expiration cannot retract already copied secrets** from a recipient's clipboard, screenshots, or local files. Third, **infrastructure providers** (such as Cloudflare edge nodes or self-hosted reverse proxies) still observe standard network metadata including source IP addresses and request timing.

## Recommended Edge Rate Limiting (Without Application Storage)

To deter automated abuse or brute-force flooding against `/api/seal` and `/api/unseal` without introducing application-layer storage, configure **Cloudflare WAF Rate Limiting Rules** directly in the Cloudflare Dashboard for your zone:

- **Rule 1 (`POST /api/seal`)**: Match `http.request.uri.path eq "/api/seal"` and `http.request.method eq "POST"`; limit to e.g. **30 requests per minute per IP**, action **Block (429)** or **Managed Challenge**.
- **Rule 2 (`POST /api/unseal`)**: Match `http.request.uri.path eq "/api/unseal"` and `http.request.method eq "POST"`; limit to e.g. **60 requests per minute per IP**, action **Block (429)**.

For Docker self-hosting behind Nginx, Caddy, or Traefik, apply equivalent reverse-proxy rate-limiting middleware on `/api/seal` and `/api/unseal`.

## Audit Status

Karzoun Seal includes automated unit, cryptographic, API security, and Playwright end-to-end tests, but has **not** been independently audited by a third-party security firm.

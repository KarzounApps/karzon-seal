# Changelog

All notable changes to **Karzoun Seal** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-12-03

### Added

- Completely stateless Cloudflare Worker backend using native Web Crypto API (`AES-256-GCM`) with unique 96-bit nonces and authenticated header AAD.
- Minimal API surface: `POST /api/seal`, `POST /api/unseal`, and `GET /api/health`.
- Versioned Base64URL token envelope (`v1`) with key identifier (`kid`) and multi-key rotation support (`ENCRYPTION_KEYS` + `ACTIVE_KEY_ID`).
- Strict security headers (`Content-Security-Policy`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`, `X-Robots-Tag: noindex, nofollow, noarchive`, and same-origin API enforcement).
- Minimalist React + TypeScript (strict) + Tailwind CSS v4 frontend with light and dark modes, keyboard accessibility, and WCAG 2.2 AA practices.
- Full English (LTR) and Arabic (RTL) internationalization with automatic browser detection and manual switching.
- Explicit-click secret retrieval screen (`/#/secret/TOKEN`) that never auto-decrypts and always renders secrets strictly as plain text.
- Dedicated Privacy & Security transparency page with honest security boundaries.
- Stateless multi-stage Docker self-hosting image reusing the exact Worker fetch handler.
- Automated Vitest security/unit test suite, Playwright end-to-end tests, and GitHub Actions CI/CD workflows.
- Complete open-source documentation (`README.md`, `README.ar.md`, `ARCHITECTURE.md`, `THREAT_MODEL.md`, `SELF_HOSTING.md`, `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`).

# Contributing to Karzoun Seal

Thank you for your interest in contributing to **Karzoun Seal**! We welcome bug reports, security improvements, accessibility refinements, translation improvements, and pull requests.

## Core Design Principles

Before proposing a feature or submitting a PR, please keep these architectural non-negotiables in mind:

1. **Zero persistent user storage**: Never introduce databases, KV stores, Redis, cookies for secrets, `localStorage` for secrets, or analytics/tracking scripts.
2. **No custom cryptography**: Use only standard Web Crypto API primitives (AES-256-GCM) and established OWASP security practices.
3. **Minimalism**: Avoid unnecessary third-party dependencies, external fonts, visual clutter, or complex workflows.
4. **Full bilingual parity**: Every user-facing string must live in both `src/i18n/en.ts` and `src/i18n/ar.ts` with proper LTR/RTL behavior.
5. **No sensitive logging**: Never log plaintext secrets, encrypted tokens, request bodies, or encryption keys.

## Development Workflow

1. Fork the repository and create a descriptive branch from `main`:
   ```bash
   git checkout -b feat/your-change
   ```
2. Install dependencies:
   ```bash
   pnpm install
   ```
3. Make your changes with clear TypeScript strict types and automated tests.
4. Verify formatting, linting, type checking, unit/security tests, and builds:
   ```bash
   pnpm run check
   ```
5. Run Playwright end-to-end tests:
   ```bash
   pnpm run test:e2e
   ```
6. Open a Pull Request using the PR template and explain **why** the change is needed.

## Security Issues

**Do not** report security vulnerabilities in public GitHub issues. Follow [SECURITY.md](./SECURITY.md) instead.

## Summary

Describe the change and why it is needed.

## Security & Architecture Checklist

- [ ] Preserves completely stateless architecture (zero persistent user data storage)
- [ ] Logs no plaintext secrets, encrypted tokens, request bodies, or encryption keys
- [ ] Keeps all UI copy centralized in both `src/i18n/en.ts` and `src/i18n/ar.ts`
- [ ] `pnpm run check` passes (format, lint, strict typecheck, Vitest, production build)
- [ ] `pnpm run test:e2e` passes

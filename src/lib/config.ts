export const DEFAULT_MAX_SECRET_BYTES = Number.parseInt(
  import.meta.env.VITE_MAX_SECRET_BYTES ?? '2048',
  10,
);

export const GITHUB_REPO_URL =
  import.meta.env.VITE_GITHUB_REPO_URL ?? 'https://github.com/KarzounApps/karzon-seal';

export const PUBLIC_APP_URL = 'https://seal.karzoun.app';

export const KARZOUN_URL = 'https://karzoun.com';

export const ALLOWED_TTL_SECONDS = [3600, 21600, 43200, 86400] as const;
export type AllowedTtlSeconds = (typeof ALLOWED_TTL_SECONDS)[number];

export const DEFAULT_TTL_SECONDS: AllowedTtlSeconds = 86400;

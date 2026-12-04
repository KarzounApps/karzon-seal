export type AppRoute = { view: 'create' } | { view: 'reveal'; token: string } | { view: 'privacy' };

const SECRET_PREFIX = '#/secret/';

export function parseHashRoute(hash: string): AppRoute {
  const normalized = hash.trim();

  if (normalized === '#/privacy' || normalized === '#/privacy/') {
    return { view: 'privacy' };
  }

  if (normalized.startsWith(SECRET_PREFIX)) {
    const rawToken = normalized.slice(SECRET_PREFIX.length);
    let token = rawToken;
    try {
      token = decodeURIComponent(rawToken);
    } catch {
      token = rawToken;
    }
    return { view: 'reveal', token: token.trim() };
  }

  return { view: 'create' };
}

export function buildShareableSecretUrl(
  token: string,
  origin: string = window.location.origin,
): string {
  return `${origin}/#/secret/${encodeURIComponent(token)}`;
}

export function navigateToHash(targetHash: string): void {
  if (window.location.hash === targetHash) {
    return;
  }
  window.location.hash = targetHash;
}

import { ApiError } from './errors';

export const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "font-src 'self'",
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
  "object-src 'none'",
].join('; ');

export const PERMISSIONS_POLICY =
  'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()';

/**
 * Applies strict security headers to every HTTP response (API and static assets).
 */
export function applySecurityHeaders(
  headers: Headers,
  options: {
    isApi: boolean;
    isHttps: boolean;
    noIndex?: boolean;
  },
): void {
  headers.set('Content-Security-Policy', CONTENT_SECURITY_POLICY);
  headers.set('Referrer-Policy', 'no-referrer');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Permissions-Policy', PERMISSIONS_POLICY);
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  headers.set('Cross-Origin-Resource-Policy', 'same-origin');

  if (options.isHttps) {
    headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains');
  }

  if (options.isApi) {
    headers.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    headers.set('Pragma', 'no-cache');
    headers.set('Expires', '0');
    headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    headers.set('Vary', 'Origin');
  } else if (options.noIndex) {
    headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  }
}

/**
 * Prevents unauthorized cross-origin API calls by validating Origin and Sec-Fetch-Site.
 */
export function assertSameOriginRequest(request: Request, requestUrl: URL): void {
  const originHeader = request.headers.get('Origin');
  if (originHeader !== null) {
    if (originHeader !== requestUrl.origin) {
      throw new ApiError(403, 'FORBIDDEN_ORIGIN', 'Cross-origin requests are not permitted.');
    }
  }

  const fetchSite = request.headers.get('Sec-Fetch-Site');
  if (fetchSite !== null && fetchSite !== 'same-origin' && fetchSite !== 'none') {
    throw new ApiError(403, 'FORBIDDEN_ORIGIN', 'Cross-origin requests are not permitted.');
  }
}

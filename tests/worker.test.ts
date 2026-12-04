import { describe, expect, it } from 'vitest';
import type { WorkerEnv } from '../worker/config';
import { handleRequest } from '../worker/handler';

const TEST_KEY = 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY';
const BASE_URL = 'https://seal.karzon.example';

function makeEnv(overrides?: Partial<WorkerEnv>): WorkerEnv {
  return {
    MASTER_ENCRYPTION_KEY: TEST_KEY,
    ACTIVE_KEY_ID: 'k1',
    MAX_SECRET_BYTES: '2048',
    ...overrides,
  };
}

function postJson(path: string, body: unknown, extraHeaders?: Record<string, string>): Request {
  return new Request(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: BASE_URL,
      'Sec-Fetch-Site': 'same-origin',
      ...extraHeaders,
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('Cloudflare Worker API handler', () => {
  it('seals and unseals a secret via POST and applies strict security headers', async () => {
    const env = makeEnv();
    const now = 1_750_000_000_000;

    const sealRes = await handleRequest(
      postJson('/api/seal', { secret: 'db_password_987654' }),
      env,
      { nowMs: () => now },
    );
    expect(sealRes.status).toBe(200);
    expect(sealRes.headers.get('Cache-Control')).toContain('no-store');
    expect(sealRes.headers.get('Referrer-Policy')).toBe('no-referrer');
    expect(sealRes.headers.get('X-Frame-Options')).toBe('DENY');
    expect(sealRes.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(sealRes.headers.get('X-Robots-Tag')).toContain('noindex');
    expect(sealRes.headers.get('Strict-Transport-Security')).toContain('max-age=');
    const csp = sealRes.headers.get('Content-Security-Policy') ?? '';
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain('unsafe-inline');

    const sealJson = (await sealRes.json()) as {
      token: string;
      ttlSeconds: number;
      expiresAt: string;
    };
    expect(sealJson.ttlSeconds).toBe(86400); // Default 24 hours
    expect(sealJson.token.length).toBeGreaterThan(20);

    const unsealRes = await handleRequest(postJson('/api/unseal', { token: sealJson.token }), env, {
      nowMs: () => now + 60_000,
    });
    expect(unsealRes.status).toBe(200);
    expect(unsealRes.headers.get('Cache-Control')).toContain('no-store');
    const unsealJson = (await unsealRes.json()) as { secret: string; expiresAt: string };
    expect(unsealJson.secret).toBe('db_password_987654');
    expect(unsealJson.expiresAt).toBe(sealJson.expiresAt);
  });

  it('rejects expired tokens with HTTP 410 TOKEN_EXPIRED using server time', async () => {
    const env = makeEnv();
    const startMs = 1_750_000_000_000;

    const sealRes = await handleRequest(
      postJson('/api/seal', { secret: 'ephemeral-token', ttlSeconds: 3600 }),
      env,
      { nowMs: () => startMs },
    );
    const { token } = (await sealRes.json()) as { token: string };

    const expiredRes = await handleRequest(postJson('/api/unseal', { token }), env, {
      nowMs: () => startMs + 3600 * 1000 + 1,
    });
    expect(expiredRes.status).toBe(410);
    const body = (await expiredRes.json()) as { error: { code: string } };
    expect(body.error.code).toBe('TOKEN_EXPIRED');
  });

  it('never accepts GET requests on /api/seal or /api/unseal', async () => {
    const env = makeEnv();

    for (const path of ['/api/seal?secret=leak', '/api/unseal?token=leak']) {
      const res = await handleRequest(new Request(`${BASE_URL}${path}`, { method: 'GET' }), env);
      expect(res.status).toBe(405);
      expect(res.headers.get('Allow')).toBe('POST');
    }
  });

  it('blocks unauthorized cross-origin API requests', async () => {
    const env = makeEnv();

    const badOriginRes = await handleRequest(
      postJson('/api/seal', { secret: 'test' }, { Origin: 'https://evil.example' }),
      env,
    );
    expect(badOriginRes.status).toBe(403);
    expect(badOriginRes.headers.get('Access-Control-Allow-Origin')).toBeNull();

    const crossSiteRes = await handleRequest(
      postJson('/api/seal', { secret: 'test' }, { 'Sec-Fetch-Site': 'cross-site' }),
      env,
    );
    expect(crossSiteRes.status).toBe(403);
  });

  it('rejects malformed requests, wrong content types, invalid TTLs, and oversized payloads', async () => {
    const env = makeEnv();

    // Wrong Content-Type
    const wrongTypeRes = await handleRequest(
      new Request(`${BASE_URL}/api/seal`, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain', Origin: BASE_URL },
        body: '{"secret":"test"}',
      }),
      env,
    );
    expect(wrongTypeRes.status).toBe(415);

    // Malformed JSON
    const badJsonRes = await handleRequest(postJson('/api/seal', '{not-json'), env);
    expect(badJsonRes.status).toBe(400);

    // Invalid TTL
    const badTtlRes = await handleRequest(
      postJson('/api/seal', { secret: 'hello', ttlSeconds: 999999 }),
      env,
    );
    expect(badTtlRes.status).toBe(400);
    expect(((await badTtlRes.json()) as { error: { code: string } }).error.code).toBe(
      'INVALID_TTL',
    );

    // Secret exceeding 2 KiB limit
    const largeSecretRes = await handleRequest(
      postJson('/api/seal', { secret: 'x'.repeat(2049), ttlSeconds: 3600 }),
      env,
    );
    expect(largeSecretRes.status).toBe(413);

    // Massive raw payload exceeding body ceiling
    const hugeBodyRes = await handleRequest(
      postJson('/api/seal', { secret: 'x'.repeat(30_000), ttlSeconds: 3600 }),
      env,
    );
    expect(hugeBodyRes.status).toBe(413);
  });

  it('exposes a minimal /api/health endpoint without sensitive data', async () => {
    const env = makeEnv();
    const res = await handleRequest(new Request(`${BASE_URL}/api/health`), env);
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toEqual({ status: 'ok', maxSecretBytes: 2048 });
    expect(JSON.stringify(body)).not.toContain(TEST_KEY);
    expect(JSON.stringify(body)).not.toContain('k1');
  });

  it('returns 500 CONFIGURATION_ERROR without leaking secrets when master key is missing', async () => {
    const res = await handleRequest(postJson('/api/seal', { secret: 'hello' }), {
      MAX_SECRET_BYTES: '2048',
    });
    expect(res.status).toBe(500);
    const body = (await res.json()) as { error: { code: string; message: string } };
    expect(body.error.code).toBe('CONFIGURATION_ERROR');
  });

  it('seals and unseals small text file secrets with encrypted filename and rejects unsafe filenames', async () => {
    const env = makeEnv();
    const now = 1_750_000_000_000;
    const csvBody = 'Access key ID,Secret access key\nAKIAIOSFODNN7EXAMPLE,secret123\n';

    const sealRes = await handleRequest(
      postJson('/api/seal', {
        secret: csvBody,
        filename: 'aws_accessKeys.csv',
        ttlSeconds: 3600,
      }),
      env,
      { nowMs: () => now },
    );
    expect(sealRes.status).toBe(200);
    const { token } = (await sealRes.json()) as { token: string };

    const unsealRes = await handleRequest(postJson('/api/unseal', { token }), env, {
      nowMs: () => now + 1000,
    });
    expect(unsealRes.status).toBe(200);
    const unsealed = (await unsealRes.json()) as { secret: string; filename?: string };
    expect(unsealed.secret).toBe(csvBody);
    expect(unsealed.filename).toBe('aws_accessKeys.csv');

    const badNameRes = await handleRequest(
      postJson('/api/seal', {
        secret: csvBody,
        filename: '../../etc/passwd',
        ttlSeconds: 3600,
      }),
      env,
      { nowMs: () => now },
    );
    expect(badNameRes.status).toBe(400);
    expect(((await badNameRes.json()) as { error: { code: string } }).error.code).toBe(
      'INVALID_FILENAME',
    );
  });
});

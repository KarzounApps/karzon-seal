import {
  DEFAULT_TTL_SECONDS,
  isAllowedTtl,
  parseMaxSecretBytes,
  resolveRuntimeConfig,
  type AllowedTtlSeconds,
  type WorkerEnv,
} from './config';
import { sealSecret, unsealSecret } from './crypto';
import { ApiError } from './errors';
import { applySecurityHeaders, assertSameOriginRequest } from './security';

export interface HandlerOptions {
  nowMs?: () => number;
}

const textDecoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false });

function jsonResponse(
  body: unknown,
  status: number,
  isHttps: boolean,
  extraHeaders?: Record<string, string>,
): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
  });
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      headers.set(k, v);
    }
  }
  applySecurityHeaders(headers, { isApi: true, isHttps });
  return new Response(JSON.stringify(body), { status, headers });
}

function assertJsonContentType(request: Request): void {
  const contentType = request.headers.get('Content-Type');
  if (!contentType) {
    throw new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Content-Type must be application/json.');
  }
  const mediaType = contentType.split(';', 1)[0]?.trim().toLowerCase();
  if (mediaType !== 'application/json') {
    throw new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Content-Type must be application/json.');
  }
}

/**
 * Reads a request body as UTF-8 text while enforcing a strict maximum byte limit
 * during streaming, preventing oversized payload memory abuse even with chunked encoding.
 */
async function readBoundedJson(
  request: Request,
  maxRawBytes: number,
): Promise<Record<string, unknown>> {
  const contentLengthHeader = request.headers.get('Content-Length');
  if (contentLengthHeader !== null) {
    const declaredLength = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(declaredLength) && declaredLength > maxRawBytes) {
      throw new ApiError(
        413,
        'PAYLOAD_TOO_LARGE',
        'Request payload exceeds the maximum allowed size.',
      );
    }
  }

  if (!request.body) {
    throw new ApiError(400, 'BAD_REQUEST', 'Request body is required.');
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      if (!value) {
        continue;
      }
      totalBytes += value.byteLength;
      if (totalBytes > maxRawBytes) {
        await reader.cancel();
        throw new ApiError(
          413,
          'PAYLOAD_TOO_LARGE',
          'Request payload exceeds the maximum allowed size.',
        );
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  if (totalBytes === 0) {
    throw new ApiError(400, 'BAD_REQUEST', 'Request body is required.');
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let rawText: string;
  try {
    rawText = textDecoder.decode(merged);
  } catch {
    throw new ApiError(400, 'BAD_REQUEST', 'Request body must be valid UTF-8.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new ApiError(400, 'BAD_REQUEST', 'Request body must be valid JSON.');
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new ApiError(400, 'BAD_REQUEST', 'Request body must be a JSON object.');
  }

  return parsed as Record<string, unknown>;
}

async function handleSeal(
  request: Request,
  requestUrl: URL,
  env: WorkerEnv,
  nowMs: number,
): Promise<Response> {
  const isHttps = requestUrl.protocol === 'https:';

  if (request.method !== 'POST') {
    throw new ApiError(
      405,
      'METHOD_NOT_ALLOWED',
      'Only POST requests are allowed for this endpoint.',
    );
  }

  assertSameOriginRequest(request, requestUrl);
  assertJsonContentType(request);

  const config = resolveRuntimeConfig(env);
  // Raw JSON envelope ceiling: allows JSON escaping of control/Unicode characters while staying bounded
  const maxRawBodyBytes = Math.min(config.maxSecretBytes * 6 + 1024, 65536);
  const body = await readBoundedJson(request, maxRawBodyBytes);

  const secret = body['secret'];
  if (typeof secret !== 'string') {
    throw new ApiError(400, 'BAD_REQUEST', 'Field "secret" must be a string.');
  }

  let filename: string | undefined;
  if (body['filename'] !== undefined && body['filename'] !== null) {
    if (typeof body['filename'] !== 'string') {
      throw new ApiError(400, 'INVALID_FILENAME', 'Field "filename" must be a string.');
    }
    if (body['filename'].trim().length > 0) {
      filename = body['filename'];
    }
  }

  let ttlSeconds: AllowedTtlSeconds = DEFAULT_TTL_SECONDS;
  if (body['ttlSeconds'] !== undefined) {
    if (!isAllowedTtl(body['ttlSeconds'])) {
      throw new ApiError(
        400,
        'INVALID_TTL',
        'Invalid expiration period. Allowed values are 3600, 21600, 43200, or 86400 seconds.',
      );
    }
    ttlSeconds = body['ttlSeconds'];
  }

  const sealed = await sealSecret({
    secret,
    ...(filename !== undefined ? { filename } : {}),
    ttlSeconds,
    maxSecretBytes: config.maxSecretBytes,
    keyring: config.keyring,
    nowMs,
  });

  return jsonResponse(
    {
      token: sealed.token,
      expiresAt: sealed.expiresAt,
      createdAt: sealed.createdAt,
      ttlSeconds: sealed.ttlSeconds,
      maxSecretBytes: config.maxSecretBytes,
    },
    200,
    isHttps,
  );
}

async function handleUnseal(
  request: Request,
  requestUrl: URL,
  env: WorkerEnv,
  nowMs: number,
): Promise<Response> {
  const isHttps = requestUrl.protocol === 'https:';

  if (request.method !== 'POST') {
    throw new ApiError(
      405,
      'METHOD_NOT_ALLOWED',
      'Only POST requests are allowed for this endpoint.',
    );
  }

  assertSameOriginRequest(request, requestUrl);
  assertJsonContentType(request);

  const config = resolveRuntimeConfig(env);
  const maxRawBodyBytes = Math.min(Math.ceil((config.maxSecretBytes + 128) * 1.5) + 512, 32768);
  const body = await readBoundedJson(request, maxRawBodyBytes);

  const token = body['token'];
  if (typeof token !== 'string') {
    throw new ApiError(400, 'INVALID_TOKEN', 'This secret link is invalid or corrupted.');
  }

  const trimmedToken = token.trim();
  const unsealed = await unsealSecret({
    token: trimmedToken,
    maxSecretBytes: config.maxSecretBytes,
    keyring: config.keyring,
    nowMs,
  });

  return jsonResponse(
    {
      secret: unsealed.secret,
      ...(unsealed.filename !== undefined ? { filename: unsealed.filename } : {}),
      expiresAt: unsealed.expiresAt,
      createdAt: unsealed.createdAt,
    },
    200,
    isHttps,
  );
}

function handleHealth(request: Request, requestUrl: URL, env: WorkerEnv): Response {
  const isHttps = requestUrl.protocol === 'https:';

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    throw new ApiError(
      405,
      'METHOD_NOT_ALLOWED',
      'Only GET requests are allowed for this endpoint.',
    );
  }

  const maxSecretBytes = parseMaxSecretBytes(env.MAX_SECRET_BYTES);
  if (request.method === 'HEAD') {
    const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
    applySecurityHeaders(headers, { isApi: true, isHttps });
    return new Response(null, { status: 200, headers });
  }

  // Intentionally exposes no secrets, key IDs, or infrastructure details
  return jsonResponse({ status: 'ok', maxSecretBytes }, 200, isHttps);
}

async function handleApiRoute(
  request: Request,
  requestUrl: URL,
  env: WorkerEnv,
  nowMs: number,
): Promise<Response> {
  const isHttps = requestUrl.protocol === 'https:';
  const pathname = requestUrl.pathname;

  try {
    if (pathname === '/api/seal') {
      return await handleSeal(request, requestUrl, env, nowMs);
    }

    if (pathname === '/api/unseal') {
      return await handleUnseal(request, requestUrl, env, nowMs);
    }

    if (pathname === '/api/health') {
      return handleHealth(request, requestUrl, env);
    }

    throw new ApiError(404, 'NOT_FOUND', 'API endpoint not found.');
  } catch (err) {
    if (err instanceof ApiError) {
      const extraHeaders: Record<string, string> = {};
      if (err.code === 'METHOD_NOT_ALLOWED') {
        extraHeaders['Allow'] = pathname === '/api/health' ? 'GET, HEAD' : 'POST';
      }
      return jsonResponse(err.toBody(), err.status, isHttps, extraHeaders);
    }

    const fallback = new ApiError(500, 'INTERNAL_ERROR', 'An unexpected error occurred.');
    return jsonResponse(fallback.toBody(), 500, isHttps);
  }
}

export async function handleRequest(
  request: Request,
  env: WorkerEnv,
  options?: HandlerOptions,
): Promise<Response> {
  const requestUrl = new URL(request.url);
  const isHttps = requestUrl.protocol === 'https:';
  const nowMs = options?.nowMs ? options.nowMs() : Date.now();

  if (requestUrl.pathname.startsWith('/api/')) {
    return handleApiRoute(request, requestUrl, env, nowMs);
  }

  if (env.ASSETS) {
    const assetResponse = await env.ASSETS.fetch(request);
    const headers = new Headers(assetResponse.headers);
    const isSecretPath = requestUrl.pathname.startsWith('/secret');
    applySecurityHeaders(headers, { isApi: false, isHttps, noIndex: isSecretPath });

    return new Response(assetResponse.body, {
      status: assetResponse.status,
      statusText: assetResponse.statusText,
      headers,
    });
  }

  const notFound = new ApiError(404, 'NOT_FOUND', 'Resource not found.');
  return jsonResponse(notFound.toBody(), 404, isHttps);
}

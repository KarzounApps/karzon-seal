import { ApiError } from './errors';

export interface WorkerEnv {
  ASSETS?: {
    fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
  };
  MASTER_ENCRYPTION_KEY?: string;
  ENCRYPTION_KEYS?: string;
  ACTIVE_KEY_ID?: string;
  MAX_SECRET_BYTES?: string;
}

export const DEFAULT_MAX_SECRET_BYTES = 2048;
export const MIN_MAX_SECRET_BYTES = 64;
export const MAX_ALLOWED_SECRET_BYTES = 16384;

export const ALLOWED_TTL_SECONDS = [3600, 21600, 43200, 86400] as const;
export type AllowedTtlSeconds = (typeof ALLOWED_TTL_SECONDS)[number];
export const DEFAULT_TTL_SECONDS: AllowedTtlSeconds = 86400;

export const KEY_ID_PATTERN = /^[A-Za-z0-9_-]{1,32}$/;
export const AES_256_KEY_BYTES = 32;

export interface KeyringConfig {
  activeKeyId: string;
  keys: ReadonlyMap<string, Uint8Array>;
}

export interface RuntimeConfig {
  maxSecretBytes: number;
  keyring: KeyringConfig;
}

export function isAllowedTtl(value: unknown): value is AllowedTtlSeconds {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    (ALLOWED_TTL_SECONDS as readonly number[]).includes(value)
  );
}

export function parseMaxSecretBytes(rawValue?: string): number {
  if (rawValue === undefined || rawValue.trim() === '') {
    return DEFAULT_MAX_SECRET_BYTES;
  }

  const parsed = Number.parseInt(rawValue.trim(), 10);
  if (
    !Number.isFinite(parsed) ||
    Number.isNaN(parsed) ||
    String(parsed) !== rawValue.trim() ||
    parsed < MIN_MAX_SECRET_BYTES ||
    parsed > MAX_ALLOWED_SECRET_BYTES
  ) {
    throw new ApiError(500, 'CONFIGURATION_ERROR', 'Server configuration is invalid.');
  }

  return parsed;
}

/**
 * Decodes a Base64 or Base64URL encoded 256-bit key into raw bytes.
 * Strictly validates encoding and exact 32-byte length.
 */
export function decodeKeyMaterial(encoded: string): Uint8Array {
  const trimmed = encoded.trim();
  if (trimmed.length === 0) {
    throw new ApiError(500, 'CONFIGURATION_ERROR', 'Server encryption key is not configured.');
  }

  const normalized = trimmed.replace(/-/g, '+').replace(/_/g, '/');
  if (!/^[A-Za-z0-9+/]+=*$/.test(normalized)) {
    throw new ApiError(500, 'CONFIGURATION_ERROR', 'Server encryption key encoding is invalid.');
  }

  const paddingLength = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(paddingLength);

  let binary: string;
  try {
    binary = atob(padded);
  } catch {
    throw new ApiError(500, 'CONFIGURATION_ERROR', 'Server encryption key encoding is invalid.');
  }

  if (binary.length !== AES_256_KEY_BYTES) {
    throw new ApiError(500, 'CONFIGURATION_ERROR', 'Server encryption key length is invalid.');
  }

  const bytes = new Uint8Array(AES_256_KEY_BYTES);
  for (let i = 0; i < AES_256_KEY_BYTES; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes;
}

/**
 * Resolves the encryption keyring from environment secrets.
 * Supports:
 * 1. Multi-key rotation via `ENCRYPTION_KEYS` JSON map + `ACTIVE_KEY_ID`.
 * 2. Single-key setup via `MASTER_ENCRYPTION_KEY` + optional `ACTIVE_KEY_ID` (defaults to "k1").
 * 3. Hybrid transition where `MASTER_ENCRYPTION_KEY` is the active key and `ENCRYPTION_KEYS` holds previous keys.
 */
export function resolveKeyring(env: WorkerEnv): KeyringConfig {
  const keys = new Map<string, Uint8Array>();

  if (env.ENCRYPTION_KEYS !== undefined && env.ENCRYPTION_KEYS.trim() !== '') {
    let parsed: unknown;
    try {
      parsed = JSON.parse(env.ENCRYPTION_KEYS);
    } catch {
      throw new ApiError(500, 'CONFIGURATION_ERROR', 'Server keyring configuration is invalid.');
    }

    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new ApiError(500, 'CONFIGURATION_ERROR', 'Server keyring configuration is invalid.');
    }

    for (const [kid, rawKey] of Object.entries(parsed as Record<string, unknown>)) {
      if (!KEY_ID_PATTERN.test(kid) || typeof rawKey !== 'string') {
        throw new ApiError(500, 'CONFIGURATION_ERROR', 'Server keyring entry is invalid.');
      }
      keys.set(kid, decodeKeyMaterial(rawKey));
    }
  }

  const configuredActiveId = env.ACTIVE_KEY_ID?.trim();
  const activeKeyId =
    configuredActiveId && configuredActiveId.length > 0 ? configuredActiveId : 'k1';

  if (!KEY_ID_PATTERN.test(activeKeyId)) {
    throw new ApiError(500, 'CONFIGURATION_ERROR', 'Server active key identifier is invalid.');
  }

  if (env.MASTER_ENCRYPTION_KEY !== undefined && env.MASTER_ENCRYPTION_KEY.trim() !== '') {
    keys.set(activeKeyId, decodeKeyMaterial(env.MASTER_ENCRYPTION_KEY));
  }

  if (!keys.has(activeKeyId)) {
    throw new ApiError(
      500,
      'CONFIGURATION_ERROR',
      'Server encryption key is not configured properly.',
    );
  }

  return {
    activeKeyId,
    keys,
  };
}

export function resolveRuntimeConfig(env: WorkerEnv): RuntimeConfig {
  return {
    maxSecretBytes: parseMaxSecretBytes(env.MAX_SECRET_BYTES),
    keyring: resolveKeyring(env),
  };
}

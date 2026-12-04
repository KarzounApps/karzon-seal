import {
  AES_256_KEY_BYTES,
  KEY_ID_PATTERN,
  type AllowedTtlSeconds,
  type KeyringConfig,
} from './config';
import { ApiError } from './errors';

export const TOKEN_VERSION_V1 = 0x01;
export const TOKEN_VERSION_V2 = 0x02;
export const AES_GCM_NONCE_BYTES = 12; // 96-bit nonce
export const AES_GCM_TAG_BITS = 128;
export const AES_GCM_TAG_BYTES = AES_GCM_TAG_BITS / 8;
export const PAYLOAD_TIMESTAMP_HEADER_BYTES = 16; // 8-byte expMs + 8-byte iatMs
const MAX_KEY_ID_BYTES = 32;
export const MAX_FILENAME_BYTES = 64;

const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;
const SAFE_FILENAME_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;
const textEncoder = new TextEncoder();
const textDecoderStrict = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false });

export interface SealResult {
  token: string;
  expiresAt: string;
  createdAt: string;
  ttlSeconds: AllowedTtlSeconds;
}

export interface UnsealResult {
  secret: string;
  expiresAt: string;
  createdAt: string;
  filename?: string;
}

export function validateFilename(raw: string): string {
  const trimmed = raw.trim();
  if (
    trimmed.length === 0 ||
    trimmed === '.' ||
    trimmed === '..' ||
    trimmed.includes('..') ||
    !SAFE_FILENAME_PATTERN.test(trimmed)
  ) {
    throw new ApiError(
      400,
      'INVALID_FILENAME',
      'Filename must be 1 to 64 safe ASCII characters (letters, digits, dot, dash, underscore).',
    );
  }
  return trimmed;
}

export function encodeBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeBase64Url(input: string): Uint8Array {
  if (input.length === 0 || !BASE64URL_PATTERN.test(input) || input.length % 4 === 1) {
    throw new ApiError(400, 'INVALID_TOKEN', 'This secret link is invalid or corrupted.');
  }

  const base64 = input.replace(/-/g, '+').replace(/_/g, '/');
  const paddingLength = (4 - (base64.length % 4)) % 4;
  const padded = base64 + '='.repeat(paddingLength);

  let binary: string;
  try {
    binary = atob(padded);
  } catch {
    throw new ApiError(400, 'INVALID_TOKEN', 'This secret link is invalid or corrupted.');
  }

  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  // Reject non-canonical trailing bits in Base64URL encoding
  if (encodeBase64Url(bytes) !== input) {
    throw new ApiError(400, 'INVALID_TOKEN', 'This secret link is invalid or corrupted.');
  }

  return bytes;
}

async function importAesGcmKey(
  rawKey: Uint8Array,
  usage: 'encrypt' | 'decrypt',
): Promise<CryptoKey> {
  if (rawKey.byteLength !== AES_256_KEY_BYTES) {
    throw new ApiError(500, 'CONFIGURATION_ERROR', 'Server encryption key length is invalid.');
  }

  // Copy into a standalone ArrayBuffer to satisfy strict Web Crypto BufferSource typing.
  const keyCopy = new Uint8Array(AES_256_KEY_BYTES);
  keyCopy.set(rawKey);

  return crypto.subtle.importKey('raw', keyCopy.buffer, { name: 'AES-GCM' }, false, [usage]);
}

function toArrayBuffer(view: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(view.byteLength);
  copy.set(view);
  return copy.buffer;
}

/**
 * Encrypts a secret (and optional sanitized filename) along with its server-computed
 * expiration timestamp into a self-contained, versioned, URL-safe AES-256-GCM token.
 *
 * Binary layout (prior to Base64URL encoding):
 *   [0]                     : version (0x01 = text only, 0x02 = text + encrypted filename)
 *   [1]                     : keyIdLength (1..32)
 *   [2 .. 2+kidLen-1]       : keyId UTF-8 bytes
 *   [2+kidLen .. +11]       : 96-bit random IV / nonce
 *   [2+kidLen+12 .. end]    : AES-256-GCM ciphertext || 128-bit auth tag
 *
 * AAD (Additional Authenticated Data):
 *   The entire unencrypted prefix [version || keyIdLength || keyId || iv].
 *
 * Plaintext layout (inside AES-256-GCM ciphertext):
 *   v1: [expMs (8B BE) || iatMs (8B BE) || secretUtf8]
 *   v2: [expMs (8B BE) || iatMs (8B BE) || filenameLen (1B) || filenameUtf8 || secretUtf8]
 */
export async function sealSecret(params: {
  secret: string;
  filename?: string;
  ttlSeconds: AllowedTtlSeconds;
  maxSecretBytes: number;
  keyring: KeyringConfig;
  nowMs?: number;
}): Promise<SealResult> {
  const { secret, ttlSeconds, maxSecretBytes, keyring } = params;
  const nowMs = params.nowMs ?? Date.now();

  if (secret.length === 0) {
    throw new ApiError(400, 'SECRET_EMPTY', 'Secret cannot be empty.');
  }

  const secretBytes = textEncoder.encode(secret);
  if (secretBytes.byteLength === 0) {
    throw new ApiError(400, 'SECRET_EMPTY', 'Secret cannot be empty.');
  }

  if (secretBytes.byteLength > maxSecretBytes) {
    throw new ApiError(
      413,
      'SECRET_TOO_LARGE',
      `Secret exceeds the maximum allowed size of ${maxSecretBytes} bytes.`,
      { maxSecretBytes, actualBytes: secretBytes.byteLength },
    );
  }

  let filenameBytes: Uint8Array | null = null;
  if (params.filename !== undefined) {
    const safeName = validateFilename(params.filename);
    filenameBytes = textEncoder.encode(safeName);
  }

  const activeRawKey = keyring.keys.get(keyring.activeKeyId);
  if (!activeRawKey) {
    throw new ApiError(500, 'CONFIGURATION_ERROR', 'Active encryption key is unavailable.');
  }

  const keyIdBytes = textEncoder.encode(keyring.activeKeyId);
  if (keyIdBytes.byteLength === 0 || keyIdBytes.byteLength > MAX_KEY_ID_BYTES) {
    throw new ApiError(500, 'CONFIGURATION_ERROR', 'Server active key identifier is invalid.');
  }

  const expiresAtMs = nowMs + ttlSeconds * 1000;
  const version = filenameBytes ? TOKEN_VERSION_V2 : TOKEN_VERSION_V1;

  // Build plaintext buffer
  const filenameHeaderBytes = filenameBytes ? 1 + filenameBytes.byteLength : 0;
  const plaintext = new Uint8Array(
    PAYLOAD_TIMESTAMP_HEADER_BYTES + filenameHeaderBytes + secretBytes.byteLength,
  );
  const plaintextView = new DataView(plaintext.buffer);
  plaintextView.setBigUint64(0, BigInt(expiresAtMs), false);
  plaintextView.setBigUint64(8, BigInt(nowMs), false);

  if (filenameBytes) {
    plaintext[PAYLOAD_TIMESTAMP_HEADER_BYTES] = filenameBytes.byteLength;
    plaintext.set(filenameBytes, PAYLOAD_TIMESTAMP_HEADER_BYTES + 1);
    plaintext.set(secretBytes, PAYLOAD_TIMESTAMP_HEADER_BYTES + 1 + filenameBytes.byteLength);
  } else {
    plaintext.set(secretBytes, PAYLOAD_TIMESTAMP_HEADER_BYTES);
  }

  // Generate unique, cryptographically secure 96-bit nonce
  const iv = new Uint8Array(AES_GCM_NONCE_BYTES);
  crypto.getRandomValues(iv);

  // Build authenticated header prefix used as AAD
  const aadLength = 2 + keyIdBytes.byteLength + AES_GCM_NONCE_BYTES;
  const aad = new Uint8Array(aadLength);
  aad[0] = version;
  aad[1] = keyIdBytes.byteLength;
  aad.set(keyIdBytes, 2);
  aad.set(iv, 2 + keyIdBytes.byteLength);

  const cryptoKey = await importAesGcmKey(activeRawKey, 'encrypt');
  const encryptedBuffer = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: toArrayBuffer(iv),
      additionalData: toArrayBuffer(aad),
      tagLength: AES_GCM_TAG_BITS,
    },
    cryptoKey,
    toArrayBuffer(plaintext),
  );

  const ciphertextAndTag = new Uint8Array(encryptedBuffer);
  const tokenBytes = new Uint8Array(aad.byteLength + ciphertextAndTag.byteLength);
  tokenBytes.set(aad, 0);
  tokenBytes.set(ciphertextAndTag, aad.byteLength);

  return {
    token: encodeBase64Url(tokenBytes),
    expiresAt: new Date(expiresAtMs).toISOString(),
    createdAt: new Date(nowMs).toISOString(),
    ttlSeconds,
  };
}

/**
 * Validates, authenticates, decrypts, and checks server-side expiration of a token.
 * Rejects tampered, malformed, unknown-version, unknown-key, and expired tokens.
 */
export async function unsealSecret(params: {
  token: string;
  maxSecretBytes: number;
  keyring: KeyringConfig;
  nowMs?: number;
}): Promise<UnsealResult> {
  const { token, maxSecretBytes, keyring } = params;
  const nowMs = params.nowMs ?? Date.now();

  // Upper bound on Base64URL token length derived from maxSecretBytes + optional v2 filename + header + tag
  const maxBinaryLength =
    2 +
    MAX_KEY_ID_BYTES +
    AES_GCM_NONCE_BYTES +
    PAYLOAD_TIMESTAMP_HEADER_BYTES +
    1 +
    MAX_FILENAME_BYTES +
    maxSecretBytes +
    AES_GCM_TAG_BYTES;
  const maxEncodedLength = Math.ceil((maxBinaryLength * 4) / 3);

  if (token.length === 0 || token.length > maxEncodedLength) {
    throw new ApiError(400, 'INVALID_TOKEN', 'This secret link is invalid or corrupted.');
  }

  const tokenBytes = decodeBase64Url(token);

  // Minimum valid binary length: version(1) + kidLen(1) + kid(1) + iv(12) + timestamps(16) + secret(1) + tag(16)
  const minBinaryLength =
    2 + 1 + AES_GCM_NONCE_BYTES + PAYLOAD_TIMESTAMP_HEADER_BYTES + 1 + AES_GCM_TAG_BYTES;
  if (tokenBytes.byteLength < minBinaryLength) {
    throw new ApiError(400, 'INVALID_TOKEN', 'This secret link is invalid or corrupted.');
  }

  const version = tokenBytes[0];
  const kidLen = tokenBytes[1];

  if (
    (version !== TOKEN_VERSION_V1 && version !== TOKEN_VERSION_V2) ||
    kidLen === undefined ||
    kidLen < 1 ||
    kidLen > MAX_KEY_ID_BYTES
  ) {
    throw new ApiError(400, 'INVALID_TOKEN', 'This secret link is invalid or corrupted.');
  }

  const headerEnd = 2 + kidLen + AES_GCM_NONCE_BYTES;
  if (tokenBytes.byteLength < headerEnd + PAYLOAD_TIMESTAMP_HEADER_BYTES + 1 + AES_GCM_TAG_BYTES) {
    throw new ApiError(400, 'INVALID_TOKEN', 'This secret link is invalid or corrupted.');
  }

  const kidBytes = tokenBytes.subarray(2, 2 + kidLen);
  let kid: string;
  try {
    kid = textDecoderStrict.decode(kidBytes);
  } catch {
    throw new ApiError(400, 'INVALID_TOKEN', 'This secret link is invalid or corrupted.');
  }

  if (!KEY_ID_PATTERN.test(kid)) {
    throw new ApiError(400, 'INVALID_TOKEN', 'This secret link is invalid or corrupted.');
  }

  const rawKey = keyring.keys.get(kid);
  if (!rawKey) {
    // Use the exact same error as authentication failure to avoid exposing key inventory
    throw new ApiError(400, 'INVALID_TOKEN', 'This secret link is invalid or corrupted.');
  }

  const aad = tokenBytes.subarray(0, headerEnd);
  const iv = tokenBytes.subarray(2 + kidLen, headerEnd);
  const ciphertextAndTag = tokenBytes.subarray(headerEnd);

  const cryptoKey = await importAesGcmKey(rawKey, 'decrypt');

  let decryptedBuffer: ArrayBuffer;
  try {
    decryptedBuffer = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: toArrayBuffer(iv),
        additionalData: toArrayBuffer(aad),
        tagLength: AES_GCM_TAG_BITS,
      },
      cryptoKey,
      toArrayBuffer(ciphertextAndTag),
    );
  } catch {
    throw new ApiError(400, 'INVALID_TOKEN', 'This secret link is invalid or corrupted.');
  }

  const plaintext = new Uint8Array(decryptedBuffer);
  if (plaintext.byteLength <= PAYLOAD_TIMESTAMP_HEADER_BYTES) {
    throw new ApiError(400, 'INVALID_TOKEN', 'This secret link is invalid or corrupted.');
  }

  const view = new DataView(plaintext.buffer, plaintext.byteOffset, plaintext.byteLength);
  const expiresAtBig = view.getBigUint64(0, false);
  const createdAtBig = view.getBigUint64(8, false);

  if (
    expiresAtBig > BigInt(Number.MAX_SAFE_INTEGER) ||
    createdAtBig > BigInt(Number.MAX_SAFE_INTEGER) ||
    expiresAtBig <= createdAtBig
  ) {
    throw new ApiError(400, 'INVALID_TOKEN', 'This secret link is invalid or corrupted.');
  }

  const expiresAtMs = Number(expiresAtBig);
  const createdAtMs = Number(createdAtBig);

  // Enforce expiration strictly on server time
  if (nowMs >= expiresAtMs) {
    throw new ApiError(410, 'TOKEN_EXPIRED', 'This secret link has expired.');
  }

  let filename: string | undefined;
  let secretOffset = PAYLOAD_TIMESTAMP_HEADER_BYTES;

  if (version === TOKEN_VERSION_V2) {
    const filenameLen = plaintext[PAYLOAD_TIMESTAMP_HEADER_BYTES];
    if (
      filenameLen === undefined ||
      filenameLen < 1 ||
      filenameLen > MAX_FILENAME_BYTES ||
      plaintext.byteLength <= PAYLOAD_TIMESTAMP_HEADER_BYTES + 1 + filenameLen
    ) {
      throw new ApiError(400, 'INVALID_TOKEN', 'This secret link is invalid or corrupted.');
    }

    const nameSlice = plaintext.subarray(
      PAYLOAD_TIMESTAMP_HEADER_BYTES + 1,
      PAYLOAD_TIMESTAMP_HEADER_BYTES + 1 + filenameLen,
    );

    let decodedName: string;
    try {
      decodedName = textDecoderStrict.decode(nameSlice);
    } catch {
      throw new ApiError(400, 'INVALID_TOKEN', 'This secret link is invalid or corrupted.');
    }

    if (
      decodedName === '.' ||
      decodedName === '..' ||
      decodedName.includes('..') ||
      !SAFE_FILENAME_PATTERN.test(decodedName)
    ) {
      throw new ApiError(400, 'INVALID_TOKEN', 'This secret link is invalid or corrupted.');
    }

    filename = decodedName;
    secretOffset = PAYLOAD_TIMESTAMP_HEADER_BYTES + 1 + filenameLen;
  }

  const secretLength = plaintext.byteLength - secretOffset;
  if (secretLength < 1 || secretLength > maxSecretBytes) {
    throw new ApiError(400, 'INVALID_TOKEN', 'This secret link is invalid or corrupted.');
  }

  let secret: string;
  try {
    secret = textDecoderStrict.decode(plaintext.subarray(secretOffset));
  } catch {
    throw new ApiError(400, 'INVALID_TOKEN', 'This secret link is invalid or corrupted.');
  }

  const result: UnsealResult = {
    secret,
    expiresAt: new Date(expiresAtMs).toISOString(),
    createdAt: new Date(createdAtMs).toISOString(),
  };

  if (filename !== undefined) {
    result.filename = filename;
  }

  return result;
}

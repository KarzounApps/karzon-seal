import { describe, expect, it } from 'vitest';
import { decodeKeyMaterial, type KeyringConfig } from '../worker/config';
import { decodeBase64Url, encodeBase64Url, sealSecret, unsealSecret } from '../worker/crypto';
import { ApiError } from '../worker/errors';

const KEY_1_B64 = 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY';
const KEY_2_B64 = 'ZmVkY2JhOTg3NjU0MzIxMGZlZGNiYTk4NzY1NDMyMTA';

function makeKeyring(
  activeKeyId = 'k1',
  entries: Record<string, string> = { k1: KEY_1_B64 },
): KeyringConfig {
  const keys = new Map<string, Uint8Array>();
  for (const [kid, b64] of Object.entries(entries)) {
    keys.set(kid, decodeKeyMaterial(b64));
  }
  return { activeKeyId, keys };
}

describe('Karzoun Seal cryptographic engine (AES-256-GCM)', () => {
  it('seals and unseals ASCII, multiline, and Arabic UTF-8 secrets', async () => {
    const keyring = makeKeyring();
    const secrets = [
      'example-api-token-not-a-real-key',
      'Line 1: user@example.com\nLine 2: P@ssw0rd!<>/"\'\\',
      'كلمة مرور حساسة: سر-كرزون-2026!@#',
      '<script>alert("xss")</script>',
    ];

    const now = 1_750_000_000_000;
    for (const secret of secrets) {
      const sealed = await sealSecret({
        secret,
        ttlSeconds: 3600,
        maxSecretBytes: 2048,
        keyring,
        nowMs: now,
      });

      // Strict unpadded Base64URL
      expect(sealed.token).toMatch(/^[A-Za-z0-9_-]+$/);
      expect(sealed.expiresAt).toBe(new Date(now + 3600 * 1000).toISOString());

      const unsealed = await unsealSecret({
        token: sealed.token,
        maxSecretBytes: 2048,
        keyring,
        nowMs: now + 1000,
      });

      expect(unsealed.secret).toBe(secret);
      expect(unsealed.expiresAt).toBe(sealed.expiresAt);
    }
  });

  it('generates a unique 96-bit nonce for every encryption of the same secret', async () => {
    const keyring = makeKeyring();
    const now = 1_750_000_000_000;

    const first = await sealSecret({
      secret: 'identical-secret',
      ttlSeconds: 86400,
      maxSecretBytes: 2048,
      keyring,
      nowMs: now,
    });
    const second = await sealSecret({
      secret: 'identical-secret',
      ttlSeconds: 86400,
      maxSecretBytes: 2048,
      keyring,
      nowMs: now,
    });

    expect(first.token).not.toBe(second.token);

    const firstBytes = decodeBase64Url(first.token);
    const secondBytes = decodeBase64Url(second.token);
    // Header: [version(1), kidLen(1), kid(2 bytes "k1"), iv(12 bytes)]
    const firstIv = firstBytes.subarray(4, 16);
    const secondIv = secondBytes.subarray(4, 16);
    expect(encodeBase64Url(firstIv)).not.toBe(encodeBase64Url(secondIv));
  });

  it('supports stateless multiple reads before expiration and enforces server-side expiration', async () => {
    const keyring = makeKeyring();
    const createdAtMs = 1_750_000_000_000;
    const ttlSeconds = 3600 as const;
    const expiresAtMs = createdAtMs + ttlSeconds * 1000;

    const sealed = await sealSecret({
      secret: 'multi-read-secret',
      ttlSeconds,
      maxSecretBytes: 2048,
      keyring,
      nowMs: createdAtMs,
    });

    // Can be opened multiple times before expiration
    for (let i = 0; i < 3; i++) {
      const result = await unsealSecret({
        token: sealed.token,
        maxSecretBytes: 2048,
        keyring,
        nowMs: expiresAtMs - 1,
      });
      expect(result.secret).toBe('multi-read-secret');
    }

    // Rejected at exact expiration timestamp
    await expect(
      unsealSecret({
        token: sealed.token,
        maxSecretBytes: 2048,
        keyring,
        nowMs: expiresAtMs,
      }),
    ).rejects.toMatchObject({ status: 410, code: 'TOKEN_EXPIRED' });

    // Rejected after expiration
    await expect(
      unsealSecret({
        token: sealed.token,
        maxSecretBytes: 2048,
        keyring,
        nowMs: expiresAtMs + 60_000,
      }),
    ).rejects.toMatchObject({ status: 410, code: 'TOKEN_EXPIRED' });
  });

  it('rejects any bit-level tampering across version, key ID (AAD), nonce, ciphertext, or auth tag', async () => {
    const keyring = makeKeyring();
    const now = 1_750_000_000_000;

    const sealed = await sealSecret({
      secret: 'tamper-evident-secret',
      ttlSeconds: 86400,
      maxSecretBytes: 2048,
      keyring,
      nowMs: now,
    });

    const originalBytes = decodeBase64Url(sealed.token);
    const tamperPositions = [
      0, // version byte
      1, // keyId length byte
      2, // keyId byte (AAD)
      6, // nonce byte (AAD + IV)
      20, // ciphertext byte
      originalBytes.length - 1, // auth tag last byte
    ];

    for (const pos of tamperPositions) {
      const mutated = new Uint8Array(originalBytes);
      mutated[pos] = (mutated[pos] ?? 0) ^ 0x01;
      const tamperedToken = encodeBase64Url(mutated);

      await expect(
        unsealSecret({
          token: tamperedToken,
          maxSecretBytes: 2048,
          keyring,
          nowMs: now + 1000,
        }),
      ).rejects.toMatchObject({ status: 400, code: 'INVALID_TOKEN' });
    }
  });

  it('supports seamless encryption key rotation and clean retirement of old keys', async () => {
    const now = 1_750_000_000_000;

    // Phase 1: Seal with k1
    const keyringV1 = makeKeyring('k1', { k1: KEY_1_B64 });
    const tokenFromK1 = await sealSecret({
      secret: 'created-under-k1',
      ttlSeconds: 86400,
      maxSecretBytes: 2048,
      keyring: keyringV1,
      nowMs: now,
    });

    // Phase 2: Rotate active key to k2 while retaining k1 for decryption
    const keyringRotated = makeKeyring('k2', { k1: KEY_1_B64, k2: KEY_2_B64 });
    const tokenFromK2 = await sealSecret({
      secret: 'created-under-k2',
      ttlSeconds: 86400,
      maxSecretBytes: 2048,
      keyring: keyringRotated,
      nowMs: now,
    });

    // Both k1 and k2 tokens decrypt cleanly during transition
    const unsealedK1 = await unsealSecret({
      token: tokenFromK1.token,
      maxSecretBytes: 2048,
      keyring: keyringRotated,
      nowMs: now + 1000,
    });
    const unsealedK2 = await unsealSecret({
      token: tokenFromK2.token,
      maxSecretBytes: 2048,
      keyring: keyringRotated,
      nowMs: now + 1000,
    });
    expect(unsealedK1.secret).toBe('created-under-k1');
    expect(unsealedK2.secret).toBe('created-under-k2');

    // Phase 3: Retire k1 after TTL window passes
    const keyringV2Only = makeKeyring('k2', { k2: KEY_2_B64 });
    await expect(
      unsealSecret({
        token: tokenFromK1.token,
        maxSecretBytes: 2048,
        keyring: keyringV2Only,
        nowMs: now + 1000,
      }),
    ).rejects.toMatchObject({ status: 400, code: 'INVALID_TOKEN' });

    const stillValidK2 = await unsealSecret({
      token: tokenFromK2.token,
      maxSecretBytes: 2048,
      keyring: keyringV2Only,
      nowMs: now + 1000,
    });
    expect(stillValidK2.secret).toBe('created-under-k2');
  });

  it('enforces exact UTF-8 secret byte limits and rejects empty or malformed inputs', async () => {
    const keyring = makeKeyring();
    const exactLimitSecret = 'a'.repeat(2048);

    const sealed = await sealSecret({
      secret: exactLimitSecret,
      ttlSeconds: 3600,
      maxSecretBytes: 2048,
      keyring,
    });
    const unsealed = await unsealSecret({
      token: sealed.token,
      maxSecretBytes: 2048,
      keyring,
    });
    expect(unsealed.secret).toBe(exactLimitSecret);

    // 2049 bytes ASCII -> rejected
    await expect(
      sealSecret({
        secret: 'a'.repeat(2049),
        ttlSeconds: 3600,
        maxSecretBytes: 2048,
        keyring,
      }),
    ).rejects.toMatchObject({ status: 413, code: 'SECRET_TOO_LARGE' });

    // Multi-byte Arabic characters exceeding 2048 UTF-8 bytes -> rejected
    await expect(
      sealSecret({
        secret: 'س'.repeat(1025), // 2050 UTF-8 bytes
        ttlSeconds: 3600,
        maxSecretBytes: 2048,
        keyring,
      }),
    ).rejects.toMatchObject({ status: 413, code: 'SECRET_TOO_LARGE' });

    // Empty secret -> rejected
    await expect(
      sealSecret({
        secret: '',
        ttlSeconds: 3600,
        maxSecretBytes: 2048,
        keyring,
      }),
    ).rejects.toBeInstanceOf(ApiError);

    // Malformed / invalid Base64URL tokens -> rejected
    for (const badToken of ['', 'not+valid/base64=', 'abc', 'A'.repeat(10000)]) {
      await expect(
        unsealSecret({
          token: badToken,
          maxSecretBytes: 2048,
          keyring,
        }),
      ).rejects.toMatchObject({ status: 400, code: 'INVALID_TOKEN' });
    }
  });

  it('encrypts optional filename inside v2 token and rejects unsafe filenames', async () => {
    const keyring = makeKeyring();
    const now = 1_750_000_000_000;
    const csvContent = 'Access key ID,Secret access key\nAKIAEXAMPLE123,wJalrXUtnFEMI/K7MDENG\n';

    const sealed = await sealSecret({
      secret: csvContent,
      filename: 'aws_accessKeys.csv',
      ttlSeconds: 3600,
      maxSecretBytes: 2048,
      keyring,
      nowMs: now,
    });

    // Filename must NOT appear in plaintext inside the token
    expect(sealed.token).not.toContain('aws_accessKeys');

    const unsealed = await unsealSecret({
      token: sealed.token,
      maxSecretBytes: 2048,
      keyring,
      nowMs: now + 5000,
    });
    expect(unsealed.secret).toBe(csvContent);
    expect(unsealed.filename).toBe('aws_accessKeys.csv');

    // Reject path traversal & control characters in filename
    for (const unsafeName of ['../etc/passwd', 'dir/file.csv', '..', 'a..b.csv', 'bad name.csv']) {
      await expect(
        sealSecret({
          secret: csvContent,
          filename: unsafeName,
          ttlSeconds: 3600,
          maxSecretBytes: 2048,
          keyring,
        }),
      ).rejects.toMatchObject({ status: 400, code: 'INVALID_FILENAME' });
    }
  });
});

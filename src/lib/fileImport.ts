export const ACCEPTED_TEXT_FILE_EXTENSIONS =
  '.csv,.env,.txt,.json,.pem,.key,.yml,.yaml,.ini,.conf,.cfg,.pub';

export type FileImportErrorCode = 'FILE_EMPTY' | 'FILE_TOO_LARGE' | 'FILE_BINARY';

export interface ImportedTextFile {
  filename: string;
  content: string;
  byteLength: number;
}

export type FileImportResult =
  { ok: true; file: ImportedTextFile } | { ok: false; error: FileImportErrorCode };

const strictUtf8Decoder = new TextDecoder('utf-8', { fatal: true });

/**
 * Sanitizes a user-supplied filename to safe ASCII characters (1..64 chars)
 * suitable for encrypted token storage and safe client-side downloads.
 */
export function sanitizeClientFilename(rawName: string): string {
  const baseName = rawName.split(/[/\\]/).pop() ?? 'secret.txt';
  let cleaned = baseName
    .trim()
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/\.{2,}/g, '.');

  if (cleaned === '' || cleaned === '.' || cleaned === '..') {
    cleaned = 'secret.txt';
  }

  if (cleaned.length > 64) {
    const dotIndex = cleaned.lastIndexOf('.');
    if (dotIndex > 0 && cleaned.length - dotIndex <= 10) {
      const ext = cleaned.slice(dotIndex);
      cleaned = cleaned.slice(0, 64 - ext.length) + ext;
    } else {
      cleaned = cleaned.slice(0, 64);
    }
  }

  return cleaned;
}

/**
 * Reads a small plain-text credential file purely in browser memory.
 * Rejects empty, oversized, and binary (non-UTF-8 / NUL-byte) files.
 */
export async function readSmallTextFile(
  file: File,
  maxSecretBytes: number,
): Promise<FileImportResult> {
  if (file.size === 0) {
    return { ok: false, error: 'FILE_EMPTY' };
  }

  if (file.size > maxSecretBytes) {
    return { ok: false, error: 'FILE_TOO_LARGE' };
  }

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  if (bytes.byteLength === 0) {
    return { ok: false, error: 'FILE_EMPTY' };
  }

  if (bytes.byteLength > maxSecretBytes) {
    return { ok: false, error: 'FILE_TOO_LARGE' };
  }

  // Reject binary files containing NUL bytes
  for (let i = 0; i < bytes.byteLength; i++) {
    if (bytes[i] === 0) {
      return { ok: false, error: 'FILE_BINARY' };
    }
  }

  let content: string;
  try {
    content = strictUtf8Decoder.decode(bytes);
  } catch {
    return { ok: false, error: 'FILE_BINARY' };
  }

  return {
    ok: true,
    file: {
      filename: sanitizeClientFilename(file.name),
      content,
      byteLength: bytes.byteLength,
    },
  };
}

/**
 * Triggers a client-side download of a revealed plaintext secret using a
 * transient in-memory Blob URL that is revoked immediately after triggering.
 */
export function downloadRevealedTextFile(filename: string, content: string): void {
  const safeName = sanitizeClientFilename(filename);
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = safeName;
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  window.setTimeout(() => {
    URL.revokeObjectURL(blobUrl);
  }, 1000);
}

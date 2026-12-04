import type { AllowedTtlSeconds } from './config';

export type ApiErrorCode =
  | 'BAD_REQUEST'
  | 'UNSUPPORTED_MEDIA_TYPE'
  | 'METHOD_NOT_ALLOWED'
  | 'FORBIDDEN_ORIGIN'
  | 'PAYLOAD_TOO_LARGE'
  | 'SECRET_EMPTY'
  | 'SECRET_TOO_LARGE'
  | 'INVALID_FILENAME'
  | 'INVALID_TTL'
  | 'INVALID_TOKEN'
  | 'TOKEN_EXPIRED'
  | 'NOT_FOUND'
  | 'CONFIGURATION_ERROR'
  | 'INTERNAL_ERROR'
  | 'NETWORK_ERROR';

export interface SealResponse {
  token: string;
  expiresAt: string;
  createdAt: string;
  ttlSeconds: AllowedTtlSeconds;
  maxSecretBytes: number;
}

export interface UnsealResponse {
  secret: string;
  filename?: string;
  expiresAt: string;
  createdAt: string;
}

export interface HealthResponse {
  status: string;
  maxSecretBytes: number;
}

export class ClientApiError extends Error {
  public readonly code: ApiErrorCode;
  public readonly status: number;

  constructor(code: ApiErrorCode, status: number, message: string) {
    super(message);
    this.name = 'ClientApiError';
    this.code = code;
    this.status = status;
  }
}

async function parseErrorResponse(response: Response): Promise<ClientApiError> {
  try {
    const data = (await response.json()) as {
      error?: { code?: ApiErrorCode; message?: string };
    };
    const code = data.error?.code ?? 'INTERNAL_ERROR';
    const message = data.error?.message ?? 'Request failed.';
    return new ClientApiError(code, response.status, message);
  } catch {
    return new ClientApiError('INTERNAL_ERROR', response.status, 'Request failed.');
  }
}

export async function sealSecretRequest(
  secret: string,
  ttlSeconds: AllowedTtlSeconds,
  filename?: string,
): Promise<SealResponse> {
  const payload: { secret: string; ttlSeconds: AllowedTtlSeconds; filename?: string } = {
    secret,
    ttlSeconds,
  };
  if (filename && filename.trim().length > 0) {
    payload.filename = filename.trim();
  }

  let response: Response;
  try {
    response = await fetch('/api/seal', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
  } catch {
    throw new ClientApiError('NETWORK_ERROR', 0, 'Network error.');
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  return (await response.json()) as SealResponse;
}

export async function unsealSecretRequest(token: string): Promise<UnsealResponse> {
  let response: Response;
  try {
    response = await fetch('/api/unseal', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ token }),
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
  } catch {
    throw new ClientApiError('NETWORK_ERROR', 0, 'Network error.');
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  return (await response.json()) as UnsealResponse;
}

export async function fetchHealthConfig(): Promise<HealthResponse | null> {
  try {
    const response = await fetch('/api/health', {
      method: 'GET',
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    if (!response.ok) {
      return null;
    }
    return (await response.json()) as HealthResponse;
  } catch {
    return null;
  }
}

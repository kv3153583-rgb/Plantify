/**
 * Safe JSON fetch helper that validates HTTP status codes, content type,
 * empty bodies, invalid JSON, network failures, and timeouts without ever
 * throwing cryptic "Unexpected end of JSON input" errors.
 */
export interface FetchJsonError extends Error {
  status?: number;
  code?: string;
}

function makeError(message: string, status?: number, code?: string): FetchJsonError {
  const err = new Error(message) as FetchJsonError;
  err.status = status;
  err.code = code;
  return err;
}

function messageForStatus(status: number): string {
  switch (status) {
    case 400:
      return 'Invalid request. Please check your message or photo and try again.';
    case 401:
      return 'Authentication required. Please sign in and try again.';
    case 403:
      return 'Access denied. You do not have permission for this action.';
    case 404:
      return 'AI service endpoint was not found. Please refresh the app and try again.';
    case 408:
    case 504:
      return 'Request timed out while waiting for the AI service. Please try again.';
    case 413:
      return 'Image is too large. Please upload a smaller photograph (under 4 MB).';
    case 429:
      return 'AI usage limit reached temporarily. Please try again shortly.';
    case 502:
    case 503:
      return 'AI service is temporarily unavailable. Please try again in a moment.';
    default:
      return status >= 500
        ? 'AI service temporarily unavailable. Please try again shortly.'
        : 'Unable to complete this request. Please try again.';
  }
}

export async function fetchJson<T = Record<string, unknown>>(
  url: string,
  options: RequestInit = {},
  timeoutMs = 45000
): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  const headers = new Headers(options.headers || {});
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }
  if (options.body && !headers.has('Content-Type') && typeof options.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }

  let resp: Response;
  try {
    resp = await fetch(url, {
      ...options,
      headers,
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw makeError('Request timed out while waiting for the AI service. Please try again.', 504, 'TIMEOUT');
    }
    throw makeError(
      'Unable to reach the server. Please check your internet connection and try again.',
      0,
      'NETWORK_ERROR'
    );
  } finally {
    window.clearTimeout(timer);
  }

  let rawText = '';
  try {
    rawText = await resp.text();
  } catch {
    throw makeError(
      resp.ok
        ? 'The server returned an incomplete response. Please try again.'
        : messageForStatus(resp.status),
      resp.status,
      'READ_ERROR'
    );
  }

  const trimmed = rawText.trim();
  if (!trimmed) {
    throw makeError(
      resp.ok
        ? 'The server returned an empty response. Please try again.'
        : messageForStatus(resp.status),
      resp.status,
      'EMPTY_RESPONSE'
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw makeError(
      resp.ok
        ? 'The server returned an unexpected response format. Please try again.'
        : messageForStatus(resp.status),
      resp.status,
      'INVALID_JSON'
    );
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    if (!resp.ok) {
      throw makeError(messageForStatus(resp.status), resp.status, 'BAD_RESPONSE');
    }
    throw makeError('The server returned an unexpected response format. Please try again.', resp.status, 'BAD_RESPONSE');
  }

  const record = parsed as Record<string, unknown>;

  if (!resp.ok) {
    const serverMsg = typeof record.error === 'string' && record.error.trim() ? record.error.trim() : undefined;
    const serverCode = typeof record.code === 'string' ? record.code : undefined;
    throw makeError(serverMsg || messageForStatus(resp.status), resp.status, serverCode);
  }

  return parsed as T;
}

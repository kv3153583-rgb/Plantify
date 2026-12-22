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

function messageForStatus(status: number, statusText = '', detail = ''): string {
  const suffix = detail ? `: ${detail}` : '';
  const statusLabel = status ? `HTTP ${status}${statusText ? ` ${statusText}` : ''}` : 'Network error';
  switch (status) {
    case 400:
      return detail || `Invalid request (${statusLabel}).`;
    case 401:
      return detail || `Authentication required (${statusLabel}).`;
    case 403:
      return detail || `Access denied (${statusLabel}).`;
    case 404:
      return detail || `AI service endpoint not found (${statusLabel}).`;
    case 408:
    case 504:
      return detail || `Request timed out while waiting for the AI service (${statusLabel}).`;
    case 413:
      return detail || `Image is too large (${statusLabel}). Please upload a smaller photograph (under 4 MB).`;
    case 429:
      return detail || `AI usage limit reached temporarily (${statusLabel}).`;
    case 502:
    case 503:
      return detail || `AI service temporarily unavailable (${statusLabel}).`;
    default:
      return `${statusLabel}${suffix}`;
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
    const rawMsg = (err as { message?: string })?.message || String(err);
    throw makeError(rawMsg || 'Network error while reaching the server.', 0, 'NETWORK_ERROR');
  } finally {
    window.clearTimeout(timer);
  }

  let rawText = '';
  try {
    rawText = await resp.text();
  } catch (err) {
    const readMsg = (err as { message?: string })?.message || String(err);
    throw makeError(
      resp.ok ? readMsg : messageForStatus(resp.status, resp.statusText, readMsg),
      resp.status,
      'READ_ERROR'
    );
  }

  const trimmed = rawText.trim();
  if (!trimmed) {
    throw makeError(
      resp.ok
        ? `Empty response body (HTTP ${resp.status}${resp.statusText ? ` ${resp.statusText}` : ''}).`
        : messageForStatus(resp.status, resp.statusText),
      resp.status,
      'EMPTY_RESPONSE'
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    const snippet = trimmed.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 220);
    const parseMsg = (err as { message?: string })?.message || String(err);
    throw makeError(
      resp.ok
        ? `Invalid JSON response (HTTP ${resp.status}): ${snippet || parseMsg}`
        : messageForStatus(resp.status, resp.statusText, snippet),
      resp.status,
      'INVALID_JSON'
    );
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    if (!resp.ok) {
      throw makeError(messageForStatus(resp.status, resp.statusText), resp.status, 'BAD_RESPONSE');
    }
    throw makeError(`Unexpected response format (HTTP ${resp.status}).`, resp.status, 'BAD_RESPONSE');
  }

  const record = parsed as Record<string, unknown>;

  if (!resp.ok) {
    const serverMsg =
      (typeof record.error === 'string' && record.error.trim()) ||
      (typeof record.message === 'string' && record.message.trim()) ||
      (typeof record.details === 'string' && record.details.trim()) ||
      '';
    const serverCode = typeof record.code === 'string' ? record.code : undefined;
    throw makeError(
      serverMsg || messageForStatus(resp.status, resp.statusText),
      resp.status,
      serverCode
    );
  }

  return parsed as T;
}

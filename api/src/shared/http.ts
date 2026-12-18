/**
 * Small fetch wrapper for third-party adapters: timeout, retry with backoff.
 * It never logs request or response bodies, headers or full URLs (they can hold secrets or personal data).
 */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly host: string
  ) {
    super(`HTTP ${status} from ${host}`);
    this.name = "HttpError";
  }
}

export type FetchJsonOptions = {
  method?: string;
  headers?: Record<string, string>;
  body?: unknown;
  timeoutMs?: number;
  retries?: number;
  retryOn?: readonly number[];
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function fetchJson<T = unknown>(url: string, options: FetchJsonOptions = {}): Promise<{ status: number; data: T }> {
  const { method = "GET", headers = {}, body, timeoutMs = 8000, retries = 2, retryOn = [429, 502, 503, 504] } = options;
  const host = new URL(url).host;
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, {
        method,
        headers: { ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs)
      });
      if (retryOn.includes(response.status) && attempt < retries) {
        lastError = new HttpError(response.status, host);
      } else if (!response.ok) {
        throw new HttpError(response.status, host);
      } else {
        const text = await response.text();
        return { status: response.status, data: (text ? JSON.parse(text) : null) as T };
      }
    } catch (error) {
      if (error instanceof HttpError) throw error;
      lastError = error;
      if (attempt >= retries) break;
    }
    await wait(200 * 2 ** attempt);
  }
  throw lastError instanceof Error ? lastError : new Error(`Request to ${host} failed`);
}

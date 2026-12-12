/** Base path of the data server (server/start.mjs). The same paths can later be served by an online backend. */
export const API_BASE = '/api';

export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

/** fetch against the data server; throws ApiError with the server's German message on any non-2xx answer. */
export async function apiRequest(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = init.body === undefined ? init.headers : { 'Content-Type': 'application/json', ...init.headers };
  const res = await fetch(API_BASE + path, { ...init, headers });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new ApiError(res.status, body?.error ?? `Server antwortet mit ${res.status}`);
  }
  return res;
}

export async function apiGet<T>(path: string): Promise<T> {
  return (await apiRequest(path)).json() as Promise<T>;
}

export async function apiPut(path: string, body: unknown): Promise<void> {
  await apiRequest(path, { method: 'PUT', body: JSON.stringify(body) });
}

export async function apiDelete(path: string): Promise<void> {
  await apiRequest(path, { method: 'DELETE' });
}

/** One path segment, e.g. a deck id. */
export const seg = (s: string) => encodeURIComponent(s);

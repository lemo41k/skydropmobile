import { apiFetch } from '../../api/client';

/** apiFetch + one automatic retry when the server says another action on the same battle is still running. */
export async function cbFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  try {
    return await apiFetch<T>(`/case-battles${path}`, options);
  } catch (e) {
    if (e instanceof Error && /in progress/i.test(e.message)) {
      await new Promise((r) => window.setTimeout(r, 350));
      return apiFetch<T>(`/case-battles${path}`, options);
    }
    throw e;
  }
}

export function post<T>(path: string, body?: unknown): Promise<T> {
  return cbFetch<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });
}

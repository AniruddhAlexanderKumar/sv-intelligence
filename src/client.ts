export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, cache: 'no-store' });
  const data = response.status === 204 ? undefined : await response.json().catch(() => undefined);
  if (!response.ok) throw new ApiError(response.status, data?.error ?? 'Could not reach Solution Velocity.');
  if (data === undefined && response.status !== 204) throw new ApiError(502, 'Solution Velocity sent an invalid response. Try again.');
  return data;
}
export const get = <T,>(url: string) => request<T>(url);
export const session = () => get<{ administrator: true }>('/api/gateway?action=session');
export const authenticate = (action: 'login' | 'logout', payload?: { email: string; password: string }) =>
  request<void>('/api/gateway?action=' + action, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload ?? {})
  });

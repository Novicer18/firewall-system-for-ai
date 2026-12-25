export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method: options.method ?? "GET",
    credentials: "same-origin",
    headers: {
      "X-Firewall-Console": "1",
      ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    // /session and /login answer 401 while signed out; reacting to those would refetch them forever.
    if (response.status === 401 && path !== "/login" && path !== "/session") window.dispatchEvent(new Event("signed-out"));
    const detail = typeof data?.detail === "string" ? data.detail : `Request failed (${response.status})`;
    throw new ApiError(response.status, detail);
  }
  return data as T;
}

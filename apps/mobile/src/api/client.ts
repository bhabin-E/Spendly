const apiBaseUrl = (
  process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:3000/v1"
).replace(/\/+$/, "");

let accessToken: string | null = null;
let refreshSession: (() => Promise<boolean>) | null = null;
let sessionExpired: (() => Promise<void>) | null = null;
let refreshInFlight: Promise<boolean> | null = null;

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function configureApiSession(
  refresh: (() => Promise<boolean>) | null,
  onExpired: (() => Promise<void>) | null,
) {
  refreshSession = refresh;
  sessionExpired = onExpired;
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit & { authenticated?: boolean } = {},
): Promise<T> {
  const { authenticated = true, ...requestInit } = init;
  const response = await send(path, requestInit, authenticated);
  if (response.status === 401 && authenticated) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      const retry = await send(path, requestInit, authenticated);
      if (retry.status !== 401) return parseResponse<T>(retry);
    }
    await sessionExpired?.();
  }
  return parseResponse<T>(response);
}

async function send(path: string, init: RequestInit, authenticated: boolean) {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (authenticated && accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }

  try {
    return await fetch(`${apiBaseUrl}${path}`, { ...init, headers });
  } catch (error) {
    if (error instanceof TypeError) {
      throw new ApiError(
        "Cannot connect to Pocketwise. Check that the API is running and the app API URL is correct.",
        0,
      );
    }
    throw error;
  }
}

async function refreshAccessToken() {
  if (!refreshSession) return false;
  if (!refreshInFlight) {
    refreshInFlight = refreshSession().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

async function parseResponse<T>(response: Response): Promise<T> {
  const text = await response.text();
  let payload: unknown;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = text;
    }
  }

  if (!response.ok) {
    const errorBody =
      typeof payload === "object" && payload !== null
        ? (payload as { message?: unknown; code?: unknown; details?: unknown })
        : undefined;
    const details = Array.isArray(errorBody?.details)
      ? errorBody.details
          .filter((detail): detail is string => typeof detail === "string")
          .join(" ")
      : "";
    const message =
      typeof errorBody?.message === "string"
        ? errorBody.message
        : `The request failed (${response.status}).`;
    throw new ApiError(
      details ? `${message} ${details}` : message,
      response.status,
      typeof errorBody?.code === "string" ? errorBody.code : undefined,
    );
  }

  return payload as T;
}

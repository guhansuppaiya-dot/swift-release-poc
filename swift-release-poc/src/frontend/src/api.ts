// Typed fetchers for the app API (contracts/openapi.yaml).

export type HealthStatus = {
  status: "ok";
  app_name: string | null;
  python_version: string;
  time_utc: string;
};

export type UserIdentity = {
  display_name: string;
  email: string;
  user_id: string | null;
  groups: string[];
  groups_status: "ok" | "unavailable";
  identity_source: "forwarded-user";
};

export type SecretStatus = {
  available: boolean;
  scope: string;
  key: string;
};

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(path);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(res.status, (body as { detail?: string }).detail ?? res.statusText);
  }
  return body as T;
}

export const getMe = () => getJson<UserIdentity>("/api/me");
export const getHealth = () => getJson<HealthStatus>("/api/health");
export const getSecretStatus = () => getJson<SecretStatus>("/api/secret-status");

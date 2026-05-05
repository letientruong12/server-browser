const base =
  typeof import.meta.env.VITE_API_URL === "string" &&
  import.meta.env.VITE_API_URL.trim()
    ? import.meta.env.VITE_API_URL.replace(/\/$/, "")
    : "http://127.0.0.1:4050";

const TOKEN_KEY = "onyx_client_token";

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(t: string | null): void {
  try {
    if (t) localStorage.setItem(TOKEN_KEY, t);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* */
  }
}

async function req<T>(
  path: string,
  init?: RequestInit & { auth?: boolean },
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init?.headers as Record<string, string>),
  };
  if (init?.auth !== false) {
    const t = getToken();
    if (t) headers.Authorization = `Bearer ${t}`;
  }
  const r = await fetch(`${base}${path}`, { ...init, headers });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    throw new Error(
      typeof (data as { error?: string }).error === "string"
        ? (data as { error: string }).error
        : `${r.status}`,
    );
  }
  return data as T;
}

export const api = {
  register(body: { email: string; password: string; displayName?: string }) {
    return req<{ token: string; user: User }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(body),
      auth: false,
    });
  },
  login(body: { email: string; password: string }) {
    return req<{ token: string; user: User }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(body),
      auth: false,
    });
  },
  me() {
    return req<User>("/api/me");
  },
  packages() {
    return req<Package[]>("/api/packages", { auth: false });
  },
  purchase(packageId: number) {
    return req<{
      licenseKey: string;
      packageName: string;
      expiresAt: string;
    }>("/api/orders", {
      method: "POST",
      body: JSON.stringify({ packageId }),
    });
  },
  myKeys() {
    return req<LicenseRow[]>("/api/me/keys");
  },
};

export type User = {
  id: number;
  email: string;
  displayName: string | null;
  role: string;
};

export type Package = {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  price_cents: number;
  duration_days: number;
};

export type LicenseRow = {
  id: number;
  key_value: string;
  status: string;
  created_at: string;
  expires_at: string | null;
  package_name: string;
};

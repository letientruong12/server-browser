const base =
  typeof import.meta.env.VITE_API_URL === "string" &&
  import.meta.env.VITE_API_URL.trim()
    ? import.meta.env.VITE_API_URL.replace(/\/$/, "")
    : "http://127.0.0.1:4050";

const TOKEN_KEY = "onyx_admin_token";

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

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const t = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init?.headers as Record<string, string>),
  };
  if (t) headers.Authorization = `Bearer ${t}`;
  const r = await fetch(`${base}${path}`, { ...init, headers });
  if (r.status === 204) return undefined as T;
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
  login(body: { email: string; password: string }) {
    return req<{ token: string; user: { role: string } }>(
      "/api/auth/login",
      {
        method: "POST",
        body: JSON.stringify(body),
      },
    );
  },
  stats() {
    return req<{
      revenueCents: number;
      orderCount: number;
      userCount: number;
      activeLicenseCount: number;
    }>("/api/admin/stats");
  },
  users() {
    return req<
      {
        id: number;
        email: string;
        display_name: string | null;
        role: string;
        created_at: string;
      }[]
    >("/api/admin/users");
  },
  createUser(body: {
    email: string;
    password: string;
    displayName?: string;
    role: string;
  }) {
    return req<{ id: number }>("/api/admin/users", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
  patchUser(
    id: number,
    body: { displayName?: string | null; role?: string; password?: string },
  ) {
    return req("/api/admin/users/" + id, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
  },
  deleteUser(id: number) {
    return req("/api/admin/users/" + id, { method: "DELETE" });
  },
  orders() {
    return req<
      {
        id: number;
        user_id: number;
        amount_cents: number;
        status: string;
        created_at: string;
        user_email: string;
        package_name: string;
      }[]
    >("/api/admin/orders");
  },
  licenses() {
    return req<
      {
        id: number;
        user_id: number;
        key_value: string;
        status: string;
        created_at: string;
        expires_at: string | null;
        email: string;
        package_name: string;
      }[]
    >("/api/admin/licenses");
  },
  revokeLicense(id: number) {
    return req("/api/admin/licenses/" + id + "/revoke", { method: "POST" });
  },
};

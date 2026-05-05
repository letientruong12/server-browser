import "dotenv/config";
import http from "node:http";
import express from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import type { Request, Response, NextFunction } from "express";
import { openDb, generateLicenseKey } from "./db.js";

const PORT = Number(process.env.PORT || 4050);
/** Mặc định `127.0.0.1` (an toàn dev). Trên VPS: `LISTEN_HOST=0.0.0.0` để nhận từ LAN/internet hoặc reverse proxy máy chủ. */
const LISTEN_HOST = process.env.LISTEN_HOST?.trim() || "127.0.0.1";
const JWT_SECRET = process.env.JWT_SECRET || "dev-insecure-secret";
const JWT_EXPIRES = "7d";

const db = openDb();
const app = express();
app.use(
  cors({
    origin: true,
    credentials: true,
  }),
);
app.use(express.json());

type JwtPayload = { sub: number; email: string; role: string };

function readJwtPayload(raw: unknown): JwtPayload | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const sub = Number(o.sub);
  const email = typeof o.email === "string" ? o.email : "";
  const role = typeof o.role === "string" ? o.role : "user";
  if (!Number.isFinite(sub) || !email) return null;
  return { sub, email, role };
}

function signToken(u: { id: number; email: string; role: string }): string {
  return jwt.sign(
    { sub: u.id, email: u.email, role: u.role },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES },
  );
}

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const h = req.headers.authorization;
  if (!h?.startsWith("Bearer ")) {
    res.status(401).json({ error: "Cần đăng nhập." });
    return;
  }
  try {
    const raw = jwt.verify(h.slice(7), JWT_SECRET);
    const p = readJwtPayload(raw);
    if (!p) {
      res.status(401).json({ error: "Token không hợp lệ." });
      return;
    }
    (req as Request & { auth?: JwtPayload }).auth = p;
    next();
  } catch {
    res.status(401).json({ error: "Phiên đăng nhập không hợp lệ." });
  }
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const auth = (req as Request & { auth?: JwtPayload }).auth;
  if (!auth || auth.role !== "admin") {
    res.status(403).json({ error: "Cần quyền admin." });
    return;
  }
  next();
}

/** --- Auth (client + admin) --- */
app.post("/api/auth/register", (req, res) => {
  const email = String(req.body?.email ?? "")
    .trim()
    .toLowerCase();
  const password = String(req.body?.password ?? "");
  const displayName = String(req.body?.displayName ?? "").trim() || null;
  if (!email || !password || password.length < 6) {
    res.status(400).json({ error: "Email và mật khẩu (≥6 ký tự) bắt buộc." });
    return;
  }
  try {
    const hash = bcrypt.hashSync(password, 10);
    const now = new Date().toISOString();
    const r = db
      .prepare(
        `INSERT INTO users (email, password_hash, display_name, role, created_at)
         VALUES (?, ?, ?, 'user', ?)`,
      )
      .run(email, hash, displayName, now);
    const id = Number(r.lastInsertRowid);
    const token = signToken({ id, email, role: "user" });
    res.status(201).json({
      token,
      user: { id, email, displayName, role: "user" },
    });
  } catch {
    res.status(409).json({ error: "Email đã được dùng." });
  }
});

app.post("/api/auth/login", (req, res) => {
  const email = String(req.body?.email ?? "")
    .trim()
    .toLowerCase();
  const password = String(req.body?.password ?? "");
  if (!email || !password) {
    res.status(400).json({ error: "Email và mật khẩu bắt buộc." });
    return;
  }
  const row = db
    .prepare(
      `SELECT id, email, password_hash, display_name, role FROM users WHERE email = ?`,
    )
    .get(email) as
    | {
        id: number;
        email: string;
        password_hash: string;
        display_name: string | null;
        role: string;
      }
    | undefined;
  if (!row || !bcrypt.compareSync(password, row.password_hash)) {
    res.status(401).json({ error: "Sai email hoặc mật khẩu." });
    return;
  }
  const token = signToken({
    id: row.id,
    email: row.email,
    role: row.role,
  });
  res.json({
    token,
    user: {
      id: row.id,
      email: row.email,
      displayName: row.display_name,
      role: row.role,
    },
  });
});

app.get("/api/me", requireAuth, (req, res) => {
  const auth = (req as Request & { auth: JwtPayload }).auth;
  const row = db
    .prepare(
      `SELECT id, email, display_name, role, created_at FROM users WHERE id = ?`,
    )
    .get(auth.sub) as
    | {
        id: number;
        email: string;
        display_name: string | null;
        role: string;
        created_at: string;
      }
    | undefined;
  if (!row) {
    res.status(404).json({ error: "Không tìm thấy user." });
    return;
  }
  res.json({
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
    createdAt: row.created_at,
  });
});

/** --- Gói & mua (client) --- */
app.get("/api/packages", (_req, res) => {
  const rows = db
    .prepare(
      `SELECT id, slug, name, description, price_cents, duration_days FROM packages WHERE active = 1 ORDER BY price_cents`,
    )
    .all() as {
    id: number;
    slug: string;
    name: string;
    description: string | null;
    price_cents: number;
    duration_days: number;
  }[];
  res.json(rows);
});

app.post("/api/orders", requireAuth, (req, res) => {
  const auth = (req as Request & { auth: JwtPayload }).auth;
  const packageId = Number(req.body?.packageId);
  if (!Number.isFinite(packageId)) {
    res.status(400).json({ error: "packageId không hợp lệ." });
    return;
  }
  const pkg = db
    .prepare(
      `SELECT id, name, price_cents, duration_days FROM packages WHERE id = ? AND active = 1`,
    )
    .get(packageId) as
    | { id: number; name: string; price_cents: number; duration_days: number }
    | undefined;
  if (!pkg) {
    res.status(404).json({ error: "Không có gói." });
    return;
  }
  const now = new Date().toISOString();
  const expires = new Date();
  expires.setUTCDate(expires.getUTCDate() + pkg.duration_days);
  const keyVal = generateLicenseKey();

  const tx = db.transaction(() => {
    const o = db
      .prepare(
        `INSERT INTO orders (user_id, package_id, amount_cents, status, created_at)
         VALUES (?, ?, ?, 'completed', ?)`,
      )
      .run(auth.sub, pkg.id, pkg.price_cents, now);
    const orderId = Number(o.lastInsertRowid);
    db.prepare(
      `INSERT INTO license_keys (user_id, package_id, order_id, key_value, status, created_at, expires_at)
       VALUES (?, ?, ?, ?, 'active', ?, ?)`,
    ).run(
      auth.sub,
      pkg.id,
      orderId,
      keyVal,
      now,
      expires.toISOString(),
    );
    return { orderId, keyVal };
  });

  try {
    const { orderId, keyVal } = tx();
    res.status(201).json({
      ok: true,
      orderId,
      licenseKey: keyVal,
      packageName: pkg.name,
      expiresAt: expires.toISOString(),
      message: "Thanh toán demo: đơn đã hoàn tất, key đã tạo.",
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Không tạo được đơn / key." });
  }
});

app.get("/api/me/keys", requireAuth, (req, res) => {
  const auth = (req as Request & { auth: JwtPayload }).auth;
  const rows = db
    .prepare(
      `SELECT lk.id, lk.key_value, lk.status, lk.created_at, lk.expires_at,
              p.name as package_name
       FROM license_keys lk
       JOIN packages p ON p.id = lk.package_id
       WHERE lk.user_id = ?
       ORDER BY lk.created_at DESC`,
    )
    .all(auth.sub) as {
    id: number;
    key_value: string;
    status: string;
    created_at: string;
    expires_at: string | null;
    package_name: string;
  }[];
  res.json(rows);
});

/** --- Manager: xác thực license (hợp đồng licenseRemote) --- */
app.post("/api/v1/licenses/validate", (req, res) => {
  const shared = process.env.LICENSE_SERVER_SECRET?.trim();
  if (shared) {
    const h = req.headers.authorization;
    if (!h?.startsWith("Bearer ") || h.slice(7) !== shared) {
      res.status(401).json({
        valid: false,
        message: "Unauthorized",
      });
      return;
    }
  }

  const licenseKey = String(
    (req.body as { licenseKey?: string })?.licenseKey ?? "",
  ).trim();
  if (!licenseKey) {
    res.status(400).json({ valid: false, message: "Thiếu licenseKey." });
    return;
  }

  const row = db
    .prepare(
      `SELECT id, status, expires_at FROM license_keys WHERE key_value = ?`,
    )
    .get(licenseKey) as
    | { id: number; status: string; expires_at: string | null }
    | undefined;

  if (!row || row.status !== "active") {
    res.json({
      valid: false,
      message: "Key không tồn tại hoặc đã bị thu hồi.",
    });
    return;
  }

  if (row.expires_at) {
    const ex = new Date(row.expires_at).getTime();
    if (ex < Date.now()) {
      res.json({ valid: false, message: "Key đã hết hạn." });
      return;
    }
  }

  res.json({ valid: true, ok: true });
});

/** --- Admin: thống kê --- */
app.get("/api/admin/stats", requireAuth, requireAdmin, (_req, res) => {
  const revenue = db
    .prepare(
      `SELECT COALESCE(SUM(amount_cents), 0) as total FROM orders WHERE status = 'completed'`,
    )
    .get() as { total: number };
  const orderCount = db
    .prepare(`SELECT COUNT(*) as c FROM orders`)
    .get() as { c: number };
  const userCount = db
    .prepare(`SELECT COUNT(*) as c FROM users WHERE role = 'user'`)
    .get() as { c: number };
  const keyCount = db
    .prepare(`SELECT COUNT(*) as c FROM license_keys WHERE status = 'active'`)
    .get() as { c: number };

  res.json({
    revenueCents: revenue.total,
    orderCount: orderCount.c,
    userCount: userCount.c,
    activeLicenseCount: keyCount.c,
  });
});

app.get("/api/admin/users", requireAuth, requireAdmin, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT id, email, display_name, role, created_at FROM users ORDER BY id DESC`,
    )
    .all() as {
    id: number;
    email: string;
    display_name: string | null;
    role: string;
    created_at: string;
  }[];
  res.json(rows);
});

app.post("/api/admin/users", requireAuth, requireAdmin, (req, res) => {
  const email = String(req.body?.email ?? "")
    .trim()
    .toLowerCase();
  const password = String(req.body?.password ?? "");
  const displayName = String(req.body?.displayName ?? "").trim() || null;
  const role = String(req.body?.role ?? "user") === "admin" ? "admin" : "user";
  if (!email || !password || password.length < 6) {
    res.status(400).json({ error: "Email và mật khẩu (≥6) bắt buộc." });
    return;
  }
  try {
    const hash = bcrypt.hashSync(password, 10);
    const now = new Date().toISOString();
    const r = db
      .prepare(
        `INSERT INTO users (email, password_hash, display_name, role, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(email, hash, displayName, role, now);
    res.status(201).json({ id: Number(r.lastInsertRowid), email, role });
  } catch {
    res.status(409).json({ error: "Email trùng." });
  }
});

app.patch("/api/admin/users/:id", requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const displayName =
    req.body?.displayName !== undefined
      ? String(req.body.displayName).trim() || null
      : undefined;
  const roleIn = req.body?.role;
  const role =
    roleIn === "admin" || roleIn === "user" ? roleIn : undefined;
  const password = req.body?.password
    ? String(req.body.password)
    : undefined;

  const cur = db
    .prepare(`SELECT id, role FROM users WHERE id = ?`)
    .get(id) as { id: number; role: string } | undefined;
  if (!cur) {
    res.status(404).json({ error: "Không thấy user." });
    return;
  }

  if (password !== undefined && password.length < 6) {
    res.status(400).json({ error: "Mật khẩu tối thiểu 6 ký tự." });
    return;
  }

  if (displayName !== undefined) {
    db.prepare(`UPDATE users SET display_name = ? WHERE id = ?`).run(
      displayName,
      id,
    );
  }
  if (role) {
    db.prepare(`UPDATE users SET role = ? WHERE id = ?`).run(role, id);
  }
  if (password) {
    const hash = bcrypt.hashSync(password, 10);
    db.prepare(`UPDATE users SET password_hash = ? WHERE id = ?`).run(
      hash,
      id,
    );
  }

  res.json({ ok: true });
});

app.delete("/api/admin/users/:id", requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const auth = (req as Request & { auth: JwtPayload }).auth;
  if (id === auth.sub) {
    res.status(400).json({ error: "Không xóa chính mình." });
    return;
  }
  const cur = db.prepare(`SELECT id, role FROM users WHERE id = ?`).get(id) as
    | { id: number; role: string }
    | undefined;
  if (!cur) {
    res.status(404).json({ error: "Không thấy user." });
    return;
  }
  const tx = db.transaction(() => {
    db.prepare(`DELETE FROM license_keys WHERE user_id = ?`).run(id);
    db.prepare(`DELETE FROM orders WHERE user_id = ?`).run(id);
    db.prepare(`DELETE FROM users WHERE id = ?`).run(id);
  });
  try {
    tx();
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Không xóa được user." });
    return;
  }
  res.status(204).send();
});

app.get("/api/admin/orders", requireAuth, requireAdmin, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT o.id, o.user_id, o.amount_cents, o.status, o.created_at,
              u.email as user_email, p.name as package_name
       FROM orders o
       JOIN users u ON u.id = o.user_id
       JOIN packages p ON p.id = o.package_id
       ORDER BY o.created_at DESC
       LIMIT 500`,
    )
    .all() as {
    id: number;
    user_id: number;
    amount_cents: number;
    status: string;
    created_at: string;
    user_email: string;
    package_name: string;
  }[];
  res.json(rows);
});

app.get("/api/admin/licenses", requireAuth, requireAdmin, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT lk.id, lk.user_id, lk.key_value, lk.status, lk.created_at, lk.expires_at,
              u.email, p.name as package_name
       FROM license_keys lk
       JOIN users u ON u.id = lk.user_id
       JOIN packages p ON p.id = lk.package_id
       ORDER BY lk.id DESC
       LIMIT 500`,
    )
    .all() as {
    id: number;
    user_id: number;
    key_value: string;
    status: string;
    created_at: string;
    expires_at: string | null;
    email: string;
    package_name: string;
  }[];
  res.json(rows);
});

app.post(
  "/api/admin/licenses/:id/revoke",
  requireAuth,
  requireAdmin,
  (req, res) => {
    const id = Number(req.params.id);
    const r = db.prepare(`UPDATE license_keys SET status = 'revoked' WHERE id = ?`).run(
      id,
    );
    if (r.changes === 0) {
      res.status(404).json({ error: "Không thấy key." });
      return;
    }
    res.json({ ok: true });
  },
);

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "onyx-website-api" });
});

const server = http.createServer(app);
server.on("error", (err: NodeJS.ErrnoException) => {
  if (err.code === "EADDRINUSE") {
    console.error(
      `[website-api] Cổng ${PORT} đang được dùng (EADDRINUSE). Có thể API đã chạy ở terminal khác.`,
    );
    console.error(`  Đóng tiến trình cũ, hoặc đổi PORT trong server/.env`);
    console.error(
      `  PowerShell: Get-NetTCPConnection -LocalPort ${PORT} | Select-Object -ExpandProperty OwningProcess`,
    );
    console.error(`  Rồi: Stop-Process -Id <PID> -Force`);
    process.exit(1);
  }
  console.error(err);
  process.exit(1);
});
server.listen(PORT, LISTEN_HOST, () => {
  console.log(`[website-api] http://${LISTEN_HOST}:${PORT}`);
  console.log(
    `  Manager: ONYX_LICENSE_VALIDATE_URL=http://127.0.0.1:${PORT}/api/v1/licenses/validate`,
  );
});

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import bcrypt from "bcryptjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const dataDir = path.join(__dirname, "..", "data");
const dbPath = path.join(dataDir, "onyx-web.db");

export type UserRow = {
  id: number;
  email: string;
  password_hash: string;
  display_name: string | null;
  role: "user" | "admin";
  created_at: string;
};

export function openDb(): Database.Database {
  fs.mkdirSync(dataDir, { recursive: true });
  const db = new Database(dbPath);
  db.pragma("foreign_keys = ON");
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      display_name TEXT,
      role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS packages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT,
      price_cents INTEGER NOT NULL,
      duration_days INTEGER NOT NULL DEFAULT 30,
      active INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      package_id INTEGER NOT NULL,
      amount_cents INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'completed',
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (package_id) REFERENCES packages(id)
    );
    CREATE TABLE IF NOT EXISTS license_keys (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      package_id INTEGER NOT NULL,
      order_id INTEGER,
      key_value TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','revoked')),
      created_at TEXT NOT NULL,
      expires_at TEXT,
      activated_at TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (package_id) REFERENCES packages(id),
      FOREIGN KEY (order_id) REFERENCES orders(id)
    );
    CREATE INDEX IF NOT EXISTS idx_license_keys_value ON license_keys(key_value);
  `);
  seedIfEmpty(db);
  return db;
}

function seedIfEmpty(db: Database.Database): void {
  const pc = db.prepare("SELECT COUNT(*) as c FROM packages").get() as { c: number };
  if (pc.c === 0) {
    const ins = db.prepare(
      `INSERT INTO packages (slug, name, description, price_cents, duration_days, active)
       VALUES (@slug, @name, @desc, @price, @days, 1)`,
    );
    ins.run({
      slug: "starter",
      name: "Starter",
      desc: "1 thiết bị · 30 ngày",
      price: 290_000,
      days: 30,
    });
    ins.run({
      slug: "pro",
      name: "Pro",
      desc: "3 thiết bị · 90 ngày",
      price: 790_000,
      days: 90,
    });
    ins.run({
      slug: "enterprise",
      name: "Enterprise",
      desc: "Không giới hạn · 365 ngày",
      price: 2_990_000,
      days: 365,
    });
  }

  const ac = db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'admin'").get() as {
    c: number;
  };
  if (ac.c === 0) {
    const email = process.env.ADMIN_SEED_EMAIL?.trim() || "admin@onyx.local";
    const pw = process.env.ADMIN_SEED_PASSWORD || "admin123";
    const hash = bcrypt.hashSync(pw, 10);
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO users (email, password_hash, display_name, role, created_at)
       VALUES (?, ?, 'Administrator', 'admin', ?)`,
    ).run(email.toLowerCase(), hash, now);
    console.log(`[seed] Admin: ${email} / (mật khẩu từ ADMIN_SEED_PASSWORD hoặc mặc định admin123)`);
  }
}

export function generateLicenseKey(): string {
  return `onyx_${crypto.randomBytes(18).toString("base64url")}`;
}

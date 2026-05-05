import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  NavLink,
  Navigate,
  Outlet,
  Route,
  Routes,
  useNavigate,
} from "react-router-dom";
import { api, getToken, setToken } from "./api";
import "./index.css";

function formatVnd(dong: number): string {
  return new Intl.NumberFormat("vi-VN").format(dong) + " đ";
}

function Login() {
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    try {
      const r = await api.login({ email, password });
      if (r.user.role !== "admin") {
        setErr("Tài khoản không có quyền admin.");
        return;
      }
      setToken(r.token);
      nav("/");
    } catch (e) {
      setErr(String(e));
    }
  };

  return (
    <div className="login-wrap">
      <h1>Onyx Admin</h1>
      <p className="muted">Đăng nhập bằng tài khoản admin.</p>
      <form onSubmit={submit}>
        <div className="form-row">
          <label>Email</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <div className="form-row">
          <label>Mật khẩu</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>
        {err ? <p className="err">{err}</p> : null}
        <button type="submit" className="btn" style={{ marginTop: 12 }}>
          Đăng nhập
        </button>
      </form>
    </div>
  );
}

function Shell() {
  const nav = useNavigate();

  const logout = () => {
  };

  if (!getToken()) return <Navigate to="/login" replace />;

  return (
    <div className="layout">
      <aside className="side">
        <h2>Menu</h2>
        <NavLink to="/" end>
          Tổng quan
        </NavLink>
        <NavLink to="/users">Người dùng</NavLink>
        <NavLink to="/orders">Đơn hàng &amp; doanh thu</NavLink>
        <NavLink to="/licenses">License</NavLink>
        <button
          type="button"
          className="btn"
          style={{ margin: "20px", width: "calc(100% - 40px)" }}
          onClick={logout}
        >
          Đăng xuất
        </button>
      </aside>
      <div className="content">
        <Outlet />
      </div>
    </div>
  );
}

function Dashboard() {
  const [s, setS] = useState<Awaited<ReturnType<typeof api.stats>> | null>(
    null,
  );
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    api
      .stats()
      .then(setS)
      .catch((e) => setErr(String(e)));
  }, []);
  if (err) return <p className="err">{err}</p>;
  if (!s) return <p className="muted">Đang tải…</p>;
  return (
    <div>
      <h1>Tổng quan</h1>
      <div className="stats">
        <div className="stat">
          <span className="muted">Doanh thu (demo)</span>
          <b>{formatVnd(s.revenueCents)}</b>
        </div>
        <div className="stat">
          <span className="muted">Đơn hàng</span>
          <b>{s.orderCount}</b>
        </div>
        <div className="stat">
          <span className="muted">User (role user)</span>
          <b>{s.userCount}</b>
        </div>
        <div className="stat">
          <span className="muted">Key đang active</span>
          <b>{s.activeLicenseCount}</b>
        </div>
      </div>
    </div>
  );
}

function Users() {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof api.users>>>([]);
  const [err, setErr] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("user");

  const load = () =>
    api.users().then(setRows).catch((e) => setErr(String(e)));

  useEffect(() => {
    load();
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    try {
      await api.createUser({ email, password, role });
      setEmail("");
      setPassword("");
      await load();
    } catch (e) {
      setErr(String(e));
    }
  };

  const del = async (id: number) => {
    if (!window.confirm("Xóa user và dữ liệu liên quan?")) return;
    try {
      await api.deleteUser(id);
      await load();
    } catch (e) {
      setErr(String(e));
    }
  };

  return (
    <div>
      <h1>Người dùng</h1>
      {err ? <p className="err">{err}</p> : null}
      <div className="card">
        <h3>Thêm user</h3>
        <form onSubmit={create}>
          <input
            placeholder="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <input
            placeholder="mật khẩu"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={6}
            required
          />
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="user">user</option>
            <option value="admin">admin</option>
          </select>
          <button type="submit" className="btn">
            Tạo
          </button>
        </form>
      </div>
      <div className="card">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Email</th>
              <th>Tên</th>
              <th>Role</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.id}>
                <td>{u.id}</td>
                <td>{u.email}</td>
                <td>{u.display_name ?? "—"}</td>
                <td>{u.role}</td>
                <td>
                  <button
                    type="button"
                    className="btn danger"
                    onClick={() => void del(u.id)}
                  >
                    Xóa
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Orders() {
  const [rows, setRows] = useState<
    Awaited<ReturnType<typeof api.orders>>
  >([]);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    api.orders().then(setRows).catch((e) => setErr(String(e)));
  }, []);
  const sum = rows.reduce((a, r) => a + r.amount_cents, 0);
  return (
    <div>
      <h1>Đơn hàng</h1>
      {err ? <p className="err">{err}</p> : null}
      <p className="muted">
        Tổng hiển thị (500 đơn gần nhất): <strong>{formatVnd(sum)}</strong>
      </p>
      <div className="card">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Khách</th>
              <th>Gói</th>
              <th>Số tiền</th>
              <th>Ngày</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((o) => (
              <tr key={o.id}>
                <td>{o.id}</td>
                <td>{o.user_email}</td>
                <td>{o.package_name}</td>
                <td>{formatVnd(o.amount_cents)}</td>
                <td>{new Date(o.created_at).toLocaleString("vi")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Licenses() {
  const [rows, setRows] = useState<
    Awaited<ReturnType<typeof api.licenses>>
  >([]);
  const [err, setErr] = useState<string | null>(null);
  const load = () =>
    api.licenses().then(setRows).catch((e) => setErr(String(e)));
  useEffect(() => {
    load();
  }, []);

  const revoke = async (id: number) => {
    if (!window.confirm("Thu hồi key này?")) return;
    try {
      await api.revokeLicense(id);
      await load();
    } catch (e) {
      setErr(String(e));
    }
  };

  return (
    <div>
      <h1>License keys</h1>
      {err ? <p className="err">{err}</p> : null}
      <div className="card">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>User</th>
              <th>Gói</th>
              <th>Key</th>
              <th>TT</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.id}</td>
                <td>{r.email}</td>
                <td>{r.package_name}</td>
                <td style={{ wordBreak: "break-all", maxWidth: 220 }}>
                  {r.key_value}
                </td>
                <td>{r.status}</td>
                <td>
                  {r.status === "active" ? (
                    <button
                      type="button"
                      className="btn danger"
                      onClick={() => void revoke(r.id)}
                    >
                      Thu hồi
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route element={<Shell />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/users" element={<Users />} />
          <Route path="/orders" element={<Orders />} />
          <Route path="/licenses" element={<Licenses />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);

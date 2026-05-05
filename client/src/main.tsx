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
import { api, getToken, setToken, type User } from "./api";
import "./index.css";

function formatVnd(dong: number): string {
  return new Intl.NumberFormat("vi-VN").format(dong) + " đ";
}

function Layout() {
  const [user, setUser] = useState<User | null>(null);
  const nav = useNavigate();

  useEffect(() => {
    if (!getToken()) {
      setUser(null);
      return;
    }
    api
      .me()
      .then(setUser)
      .catch(() => {
        setToken(null);
        setUser(null);
      });
  }, []);

  const logout = () => {
    setToken(null);
    setUser(null);
    nav("/");
  };

  return (
    <div className="app">
      <header className="top">
        <NavLink to="/" className="brand">
          Onyx
        </NavLink>
        <nav className="nav">
          <NavLink to="/">Trang chủ</NavLink>
          <NavLink to="/packages">Mua gói</NavLink>
          {user ? (
            <>
              <NavLink to="/keys">Key của tôi</NavLink>
              <span className="who">{user.email}</span>
              <button type="button" className="btn ghost" onClick={logout}>
                Đăng xuất
              </button>
            </>
          ) : (
            <>
              <NavLink to="/login">Đăng nhập</NavLink>
              <NavLink to="/register">Đăng ký</NavLink>
            </>
          )}
        </nav>
      </header>
      <main className="main">
        <Outlet context={{ user, setUser }} />
      </main>
    </div>
  );
}

function Home() {
  return (
    <div className="card">
      <h1>Onyx Antidetect</h1>
      <p className="lead">
        Đăng ký tài khoản, mua gói và lấy <strong>key kích hoạt</strong> để nhập
        trong ứng dụng Onyx Manager sau khi cài đặt.
      </p>
      <div className="row">
        <NavLink to="/register" className="btn primary">
          Tạo tài khoản
        </NavLink>
        <NavLink to="/packages" className="btn">
          Xem gói
        </NavLink>
      </div>
    </div>
  );
}

function Register() {
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    try {
      const r = await api.register({ email, password, displayName });
      setToken(r.token);
      nav("/keys");
    } catch (e) {
      setErr(String(e));
    }
  };

  return (
    <div className="card narrow">
      <h1>Đăng ký</h1>
      <form onSubmit={submit} className="form">
        <label>
          Email
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            type="email"
            required
          />
        </label>
        <label>
          Tên hiển thị
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />
        </label>
        <label>
          Mật khẩu
          <input
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            type="password"
            minLength={6}
            required
          />
        </label>
        {err ? <p className="err">{err}</p> : null}
        <button type="submit" className="btn primary">
          Đăng ký
        </button>
      </form>
    </div>
  );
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
      setToken(r.token);
      nav("/keys");
    } catch (e) {
      setErr(String(e));
    }
  };

  return (
    <div className="card narrow">
      <h1>Đăng nhập</h1>
      <form onSubmit={submit} className="form">
        <label>
          Email
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            type="email"
            required
          />
        </label>
        <label>
          Mật khẩu
          <input
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            type="password"
            required
          />
        </label>
        {err ? <p className="err">{err}</p> : null}
        <button type="submit" className="btn primary">
          Đăng nhập
        </button>
      </form>
    </div>
  );
}

function Packages() {
  const [list, setList] = useState<Awaited<ReturnType<typeof api.packages>>>(
    [],
  );
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  useEffect(() => {
    api.packages().then(setList).catch(() => setList([]));
  }, []);

  const buy = async (id: number) => {
    if (!getToken()) {
      setMsg("Hãy đăng nhập để mua.");
      return;
    }
    setBusy(id);
    setMsg(null);
    try {
      const r = await api.purchase(id);
      setMsg(
        `Đã tạo key: ${r.licenseKey} (hết hạn ${new Date(r.expiresAt).toLocaleDateString("vi")}) — sao chép vào Onyx Manager.`,
      );
    } catch (e) {
      setMsg(String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="card">
      <h1>Gói dịch vụ</h1>
      <p className="muted">Thanh toán demo: bấm mua sẽ tạo đơn và key ngay.</p>
      {msg ? <p className="info">{msg}</p> : null}
      <div className="grid">
        {list.map((p) => (
          <div key={p.id} className="pkg">
            <h2>{p.name}</h2>
            <p className="price">{formatVnd(p.price_cents)}</p>
            <p className="muted">{p.description}</p>
            <p className="muted">{p.duration_days} ngày</p>
            <button
              type="button"
              className="btn primary"
              disabled={busy === p.id}
              onClick={() => void buy(p.id)}
            >
              {busy === p.id ? "…" : "Mua gói"}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function Keys() {
  const [rows, setRows] = useState<
    Awaited<ReturnType<typeof api.myKeys>>
  >([]);
  const [err, setErr] = useState<string | null>(null);

  const load = () => {
    api
      .myKeys()
      .then(setRows)
      .catch((e) => setErr(String(e)));
  };

  useEffect(() => {
    load();
  }, []);

  if (!getToken()) return <Navigate to="/login" replace />;

  return (
    <div className="card">
      <h1>Key kích hoạt</h1>
      <p className="muted">
        Dán key vào bước cài đặt lần đầu trong Onyx Manager.
      </p>
      {err ? <p className="err">{err}</p> : null}
      <table className="table">
        <thead>
          <tr>
            <th>Gói</th>
            <th>Key</th>
            <th>Trạng thái</th>
            <th>Hết hạn</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>{r.package_name}</td>
              <td>
                <code className="key">{r.key_value}</code>
              </td>
              <td>{r.status}</td>
              <td>
                {r.expires_at
                  ? new Date(r.expires_at).toLocaleDateString("vi")
                  : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" className="btn ghost" onClick={load}>
        Làm mới
      </button>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/register" element={<Register />} />
          <Route path="/login" element={<Login />} />
          <Route path="/packages" element={<Packages />} />
          <Route path="/keys" element={<Keys />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);

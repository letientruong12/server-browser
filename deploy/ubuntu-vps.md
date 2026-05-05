# Triển khai website-server lên Ubuntu (VPS)

Ví dụ máy: `57.129.77.61`, SSH cổng `22`.

## Port giống bản dev

| Dịch vụ | Cổng | Ghi chú |
|--------|------|--------|
| API Express + SQLite | **4050** | `better-sqlite3` cần build native trên server |
| Giao diện user (SPA build) | **5174** | `vite build` + `serve` hoặc Nginx |
| Giao diện admin (SPA build) | **5175** | tương tự |

## 1. Chuẩn bị VPS

```bash
ssh user@57.129.77.61 -p 22
sudo apt update && sudo apt install -y build-essential git curl
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
```

Mở tường lửa (nếu dùng `ufw`):

```bash
sudo ufw allow OpenSSH
sudo ufw allow 4050/tcp
sudo ufw allow 5174/tcp
sudo ufw allow 5175/tcp
sudo ufw enable   # chỉ sau khi chắc SSH vẫn vào được
```

## 2. Đặt code & cài npm

```bash
cd ~
git clone <YOUR_REPO_URL> firefoxbrower
cd firefoxbrower/website-server
npm install
```

## 3. Biến môi trường API

```bash
cp server/.env.example server/.env
nano server/.env
```

Bắt buộc chỉnh thật trên VPS:

- `JWT_SECRET` — chuỗi ngẫu nhiên dài  
- `LICENSE_SERVER_SECRET` — nếu dùng; khớp `ONYX_LICENSE_SERVER_SECRET` trên máy Manager  
- `LISTEN_HOST=0.0.0.0` — để API lắng nghe trên mọi interface (đạt được từ `http://57.129.77.61:4050`)  
- `PORT=4050` — giữ mặc định  

Seed admin Xem `ADMIN_SEED_EMAIL` / `ADMIN_SEED_PASSWORD` trong `.env`; đổi mật khẩu sau lần đăng nhập đầu.

## 4. Build & chạy API

```bash
cd ~/firefoxbrower/website-server/server
npm run build
node dist/index.js
```

Để giữ cổng 4050: dùng `tmux`，`screen`，hoặc `systemd` (mẫu bên dưới).

## 5. Build SPA với đúng URL API

Browser gọi API theo hostname/cổng công khai. Trước khi build frontend, set **`VITE_API_URL`**:

```bash
cd ~/firefoxbrower/website-server
export VITE_API_URL=http://57.129.77.61:4050
npm run build -w onyx-website-client
npm run build -w onyx-website-admin
```

Không được hardcode chỉ `127.0.0.1` — khi đó trình duyệt của user sẽ gọi nhầm máy họ.

## 6. Phục vụ SPA trên cổng 5174 và 5175

Cần SPA fallback (rewrite mọi path về `index.html`). Ví dụ dùng `serve`:

```bash
sudo npm install -g serve
serve -s client/dist -l 5174   # một terminal/process
serve -s admin/dist -l 5175    # một terminal/process
```

Kiểm tra:

- User: `http://57.129.77.61:5174`  
- Admin: `http://57.129.77.61:5175`  
- API: `http://57.129.77.61:4050/api/health`  

## 7. Nối Onyx Manager (máy khách QA)

Trong `.env.local` của repo Manager (không chỉ VPS):

```env
ONYX_LICENSE_VALIDATE_URL=http://57.129.77.61:4050/api/v1/licenses/validate
# Nếu đã đặt LICENSE_SERVER_SECRET:
ONYX_LICENSE_SERVER_SECRET=<giống VALUE trong server/.env>
```

SQLite lưu tại `website-server/server/data/onyx-web.db` — nên backup thư mục `data/` định kỳ.

---

## Mẫu systemd (API)

`/etc/systemd/system/onyx-website-api.service`:

```ini
[Unit]
Description=Onyx website API
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/home/user/firefoxbrower/website-server/server
Environment=NODE_ENV=production
ExecStart=/usr/bin/node dist/index.js
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

Sau đó:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now onyx-website-api.service
sudo systemctl status onyx-website-api.service
```

Đảm bảo file `server/.env` có `LISTEN_HOST=0.0.0.0` và user `www-data` đọc/ghi được thư mục chứa `data/onyx-web.db` (hoặc chạy với user triển khai của bạn).

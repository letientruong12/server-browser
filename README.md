# Onyx — Website & API

Ba phần chạy độc lập:

| Thư mục   | Mô tả | Port dev |
|-----------|--------|----------|
| `server/` | API Express + SQLite (`data/onyx-web.db`) | **4050** |
| `client/` | Trang công khai: chủ, đăng ký/đăng nhập, mua gói, key | **5174** |
| `admin/`  | Quản trị: doanh thu, đơn hàng, user CRUD, thu hồi license | **5175** |

## Cài đặt (npm workspaces — **một lệnh**)

```bash
cd website-server
npm install
```

Không dùng `postinstall` gọi lồng `npm` (trên Windows dễ lỗi `'npm' is not recognized` hoặc vòng lặp).

Sao chép `server/.env.example` → `server/.env` và chỉnh `JWT_SECRET`; tuỳ chọn `LICENSE_SERVER_SECRET` (khớp `ONYX_LICENSE_SERVER_SECRET` trong Manager).

## Chạy dev (một terminal)

```bash
cd website-server
npm run dev
```

Hoặc từng phần:

```bash
npm run dev -w onyx-website-api
npm run dev -w onyx-website-client
npm run dev -w onyx-website-admin

## Tài khoản admin mặc định

Lần đầu chạy API, nếu chưa có user `role=admin`, seed tạo theo `ADMIN_SEED_EMAIL` / `ADMIN_SEED_PASSWORD` trong `server/.env` (mặc định `admin@onyx.local` / `admin123`). Đổi ngay trên môi trường thật.

## Cổng 4050 đã có tiến trình khác (`EADDRINUSE`)

Đóng instance API cũ, hoặc trong `server/.env` đặt `PORT=4051` và cập nhật `ONYX_LICENSE_VALIDATE_URL` bên Manager cho khớp.

PowerShell:

```powershell
Get-NetTCPConnection -LocalPort 4050 | Select-Object -ExpandProperty OwningProcess
Stop-Process -Id <PID> -Force
```

## Nối Onyx Manager

Trong `.env.local` gốc repo Firefox/Manager:

```env
ONYX_LICENSE_VALIDATE_URL=http://127.0.0.1:4050/api/v1/licenses/validate
# Nếu server/.env có LICENSE_SERVER_SECRET:
ONYX_LICENSE_SERVER_SECRET=cùng-giá-trị
```

Cột `packages.price_cents` và `orders.amount_cents` lưu **số tiền VND nguyên** (tên cột lịch sử).

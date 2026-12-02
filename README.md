<div align="center">

# RoomBook.

**Không gian cho những ý tưởng — Nền tảng tra cứu và đặt phòng học nhóm dành cho sinh viên**

[![Live Demo](https://img.shields.io/badge/Live_Demo-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://roombook-mvp-phi.vercel.app)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev)
[![Vite 8](https://img.shields.io/badge/Vite-8-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev)
[![Hono 4](https://img.shields.io/badge/Hono-4-E36002?style=for-the-badge&logo=hono&logoColor=white)](https://hono.dev)
[![PostgreSQL](https://img.shields.io/badge/Supabase-PostgreSQL_17-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org)

[**Trải nghiệm Live Demo**](https://roombook-mvp-phi.vercel.app) · [**Kiến trúc hệ thống**](#kiến-trúc-hệ-thống) · [**API Reference**](#api-reference) · [**Hướng dẫn cài đặt**](#hướng-dẫn-chạy-cục-bộ)

</div>

---

## Tổng quan

**RoomBook** là ứng dụng web Full-Stack phục vụ tra cứu lịch trống và đặt phòng học nhóm trong trường đại học. Dự án kết hợp giao diện hiện đại (ngôn ngữ thiết kế **Google Stitch** + chuyển động **GSAP ScrollTrigger**) với backend serverless **Hono** và cơ sở dữ liệu **Supabase PostgreSQL**, đảm bảo tính toàn vẹn dữ liệu ở tầng database trước các tình huống đặt trùng đồng thời (race condition).

### Điểm nhấn kỹ thuật

| Khía cạnh | Giải pháp triển khai |
|---|---|
| **Chống đặt trùng nguyên tử** | Ràng buộc cứng `EXCLUDE USING gist (room_id WITH =, tstzrange(start_time, end_time, '[)') WITH &&) WHERE (status = 'active')` ngay tại PostgreSQL — cho phép 2 khung giờ liền kề (`09:00–10:00` và `10:00–11:00`) nhưng chặn tuyệt đối mọi trùng lặp đồng thời. |
| **Giới hạn hạn mức đồng thời** | Dùng `pg_advisory_xact_lock` theo người dùng trong transaction để đảm bảo mỗi sinh viên không vượt quá **3 lịch `active` sắp tới**, kể cả khi gửi nhiều request song song. |
| **Phiên đăng nhập có thể thu hồi** | Token phiên lưu dạng băm (`token_hash`) trong bảng `sessions`, cấp qua cookie `HttpOnly; SameSite=Lax; Secure`, thu hồi ngay lập tức (`revoked_at`) khi đăng xuất. |
| **Bảo mật & Phân quyền** | Kích hoạt **Row Level Security (RLS)** trên toàn bộ 4 bảng (`users`, `sessions`, `rooms`, `bookings`); tách bạch vai trò `student` / `admin`; chặn giả mạo `role` khi đăng ký và kiểm tra quyền sở hữu khi hủy lịch. |
| **Kiểm thử trên PostgreSQL thật** | 27 bài test tích hợp Vitest chạy trực tiếp trên PostgreSQL trong schema tạm `test_run_<uuid>` tự dọn dẹp sau khi chạy — không mock database. |

---

## Tính năng chính

### Dành cho Sinh viên (`student`)
- **Đăng ký & Đăng nhập:** Chuẩn hóa email tự động, xác thực an toàn bằng `HttpOnly` cookie, thu hồi phiên tức thì khi đăng xuất.
- **Tra cứu lịch phòng trực quan:** Xem lịch trống khung giờ `07:00 – 21:00` theo bước `30 phút` (múi giờ `Asia/Ho_Chi_Minh`), lọc theo ngày và theo từng phòng.
- **Đặt phòng nhanh:** Chọn khoảng thời gian nửa mở `[start, end)`, nhập tiêu đề & mục đích sử dụng; kiểm tra tức thời trùng lịch và giới hạn tối đa 3 lịch `active`.
- **Quản lý lịch cá nhân (`Lịch của tôi`):** Xem danh sách lịch sắp tới và lịch sử; tự hủy lịch trước giờ bắt đầu (xóa mềm `cancelled`, giải phóng khung giờ ngay lập tức).

### Dành cho Quản trị viên (`admin`)
- **Bảng điều phối toàn bộ lịch đặt:** Xem và lọc toàn bộ lịch theo ngày, phòng và trạng thái (`active`, `cancelled`, `revoked`).
- **Thu hồi lịch (Revoke):** Thu hồi lịch đang hoạt động kèm **lý do bắt buộc (`5–300` ký tự)**; lưu vết `revoked_by`, `revoked_at`, `revoke_reason` và hiển thị minh bạch cho sinh viên tại mục `Lịch của tôi → Lịch sử`.

---

## Kiến trúc hệ thống

```mermaid
flowchart LR
  Browser["React 19 + Vite 8 + GSAP UI"] -->|"/api/* (HttpOnly Cookie)"| Vercel["Vercel Serverless / Hono 4 API"]
  Vercel -->|"pg Pool + Advisory Locks"| DB[("Supabase PostgreSQL 17\nGiST Exclusion + RLS")]
  Vercel -.->|"Static SPA Rewrite"| Browser
```

### Cấu trúc thư mục

```text
roombook/
├── api/                    # Vercel Serverless entry point (Hono handler)
├── server/
│   ├── app.ts              # Hono app & middleware wiring
│   ├── dev.ts              # Local Node server (@hono/node-server, port 3001)
│   ├── db/pool.ts          # PostgreSQL connection pool
│   ├── lib/                # Booking validation, crypto, error handling, VN timezone
│   ├── middleware/auth.ts  # Session verification & role guards (requireAuth / requireAdmin)
│   └── routes/             # auth.ts, rooms.ts, bookings.ts, admin.ts
├── src/
│   ├── App.tsx             # Main layout & GSAP ScrollTrigger transitions
│   ├── components/         # ScheduleView, BookingModal, MyBookingsView, AdminBookingsView, AuthModal
│   └── lib/                # Typed API client & timezone formatting helpers
├── supabase/
│   ├── migrations/         # 0001_init_roombook.sql (GiST exclusion, CHECK constraints, RLS)
│   └── seed.ts             # Idempotent seed script (3 rooms + 3 demo accounts)
├── scripts/migrate.ts      # Migration runner
├── tests/                  # 7 Vitest suites (27 integration & unit tests)
└── docs/                   # Project brief, design spec, implementation plan & AC evidence
```

---

## API Reference

Tất cả endpoint sử dụng tiền tố `/api` và xác thực qua cookie phiên `HttpOnly`.

| Nhóm | Method | Endpoint | Quyền | Mô tả |
|---|---|---|---|---|
| **Auth** | `POST` | `/api/auth/register` | Public | Đăng ký tài khoản `student` mới |
| **Auth** | `POST` | `/api/auth/login` | Public | Đăng nhập và cấp cookie phiên `HttpOnly` |
| **Auth** | `POST` | `/api/auth/logout` | Authenticated | Thu hồi phiên trên DB và xóa cookie |
| **Auth** | `GET` | `/api/auth/me` | Authenticated | Lấy thông tin người dùng hiện tại |
| **Rooms** | `GET` | `/api/rooms` | Public | Danh sách các phòng học đang hoạt động |
| **Bookings** | `GET` | `/api/bookings` | Public | Tra cứu lịch phòng theo `?date=YYYY-MM-DD&roomId=...` |
| **Bookings** | `GET` | `/api/bookings/me` | Authenticated | Xem danh sách lịch sắp tới & lịch sử của bản thân |
| **Bookings** | `POST` | `/api/bookings` | Authenticated | Tạo lịch đặt phòng mới (kiểm tra trùng & hạn mức) |
| **Bookings** | `POST` | `/api/bookings/:id/cancel` | Owner | Chủ lịch tự hủy trước giờ bắt đầu (soft-cancel) |
| **Bookings** | `POST` | `/api/bookings/:id/revoke` | Admin | Quản trị viên thu hồi lịch kèm lý do (`5–300` ký tự) |
| **Admin** | `GET` | `/api/admin/bookings` | Admin | Xem & lọc toàn bộ lịch (`date`, `roomId`, `status`) |

---

## Bản Deploy Production & Tài khoản mẫu

- **Production URL:** https://roombook-mvp-phi.vercel.app

| Vai trò | Email | Mật khẩu |
|---|---|---|
| Sinh viên 1 | `sv1@roombook.edu.vn` | `RoomBook@2026` |
| Sinh viên 2 | `sv2@roombook.edu.vn` | `RoomBook@2026` |
| Quản trị viên | `admin@roombook.edu.vn` | `AdminBook@2026` |

---

## Hướng dẫn chạy cục bộ

### Yêu cầu môi trường
- **Node.js** `>= 20` (khuyến nghị `22.x` hoặc `24.x`)
- **PostgreSQL 16/17** hoặc project **Supabase Cloud**

### Các bước thiết lập

1. **Clone repository & cài đặt thư viện**

```bash
git clone https://github.com/VectorNguyen/roombook.git
cd roombook
npm install
```

2. **Cấu hình biến môi trường**

Sao chép file mẫu `.env.example` thành `.env` và điền thông tin kết nối PostgreSQL / Supabase:

```bash
cp .env.example .env
```

| Biến môi trường | Bắt buộc | Mô tả |
|---|---|---|
| `DATABASE_URL` | Có | Chuỗi kết nối PostgreSQL / Supabase Session Pooler URI |
| `TEST_DATABASE_URL` | Khi chạy test | Chuỗi kết nối dùng cho Vitest (chạy trong schema tạm tự xóa) |
| `AUTH_SECRET` | Có | Chuỗi bí mật tối thiểu 32 ký tự để bảo vệ phiên trên server |
| `APP_TIMEZONE` | Tùy chọn | Mặc định `Asia/Ho_Chi_Minh` |
| `SEED_STUDENT_PASSWORD` | Tùy chọn | Mật khẩu seed mặc định cho tài khoản sinh viên |
| `SEED_ADMIN_PASSWORD` | Tùy chọn | Mật khẩu seed mặc định cho tài khoản quản trị viên |

3. **Khởi tạo schema & dữ liệu mẫu**

```bash
npm run db:migrate
npm run db:seed
```

4. **Khởi chạy phát triển**

Chạy song song API server (`http://localhost:3001`) và Vite frontend (`http://localhost:5173`):

```bash
# Terminal 1 — Hono API Server
npm run dev:api

# Terminal 2 — React + Vite Frontend
npm run dev
```

---

## Kiểm thử & Xác minh chất lượng

| Lệnh | Mục đích | Kết quả xác minh |
|---|---|---|
| `npm test` | Chạy toàn bộ suite **Vitest** trên PostgreSQL thật (schema cô lập `test_run_<uuid>`) | **7/7 files · 27/27 tests pass** |
| `npm run lint` | Kiểm tra chất lượng mã nguồn với **Oxlint** | **0 errors** |
| `npm run build` | Kiểm tra TypeScript cả FE & BE (`tsc -b`) và đóng gói production (`vite build`) | **Pass (exit code 0)** |
| Live Smoke Test | Kiểm thử đầu-cuối trên production (`sv1`, `sv2`, `admin`) | **14/14 bước pass** |

---

## Tài liệu dự án

- [Project Brief](docs/01-project-brief.md)
- [Đặc tả thiết kế (Design Spec)](docs/superpowers/specs/2026-12-02-roombook-mvp-design.md)
- [Kế hoạch triển khai (Implementation Plan)](docs/superpowers/plans/2026-12-02-roombook-mvp.md)
- [Báo cáo bằng chứng nghiệm thu (AC-01 → AC-18)](docs/evidence/mvp-v1-verification.md)
- [Checklist kiểm chứng](docs/05-verification-checklist.md)

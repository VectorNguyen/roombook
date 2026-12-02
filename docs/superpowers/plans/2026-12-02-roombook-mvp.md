# RoomBook MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Nâng cấp RoomBook từ React/Vite starter tĩnh thành bản MVP chạy thật gồm 9 module (Auth, Xem lịch, Đặt phòng, Chống trùng đồng thời, Lịch của tôi, Quyền sở hữu & Hủy, Thu hồi, Nghiệm thu, Deploy) tái sử dụng 100% thiết kế UI hiện tại, dùng Supabase Cloud PostgreSQL cho backend data và Vercel cho hosting frontend + `/api/*`.

**Architecture:** Giữ nguyên repository React 19 + TypeScript + Vite 8 hiện tại, bổ sung ứng dụng REST API Hono (`server/app.ts`) được mount qua một Vercel Function duy nhất (`api/[...route].ts` + `vercel.json`) và chạy local song song với Vite proxy (`server/dev.ts`). Mọi dữ liệu (`users`, `sessions`, `rooms`, `bookings`) lưu trên Supabase Cloud PostgreSQL qua kết nối server `DATABASE_URL` với RLS chặn `anon`, chống trùng lịch bằng PostgreSQL `EXCLUDE USING gist` trên khoảng nửa mở `[start_time, end_time)` khi `status = 'active'`.

**Tech Stack:** React 19, TypeScript, Vite 8, GSAP (sẵn có), Hono (`hono`, `@hono/node-server`), PostgreSQL driver (`pg`, `@types/pg`), Vitest (`vitest`), Supabase Cloud (PostgreSQL + `btree_gist`), Vercel (Static Vite + Node.js Serverless Function).

**Spec:** [docs/superpowers/specs/2026-12-02-roombook-mvp-design.md](../specs/2026-12-02-roombook-mvp-design.md)

---

## Global Constraints

- **Giữ nguyên thiết kế UI hiện tại:** Không thay đổi bảng màu, typography (`Be Vietnam Pro`), hero, card phòng, bento, GSAP animations trong `src/App.css` và `src/App.tsx`; chỉ bổ sung đúng các view/modal mới theo cùng design token và đảm bảo responsive ở `375px`.
- **Không persistence giả:** Tuyệt đối không dùng `localStorage`, `sessionStorage` hoặc mảng hằng số (`src/data.ts`) để giả lập danh sách phòng hay lịch đã lưu; mọi dữ liệu nghiệp vụ đọc/ghi từ Supabase Cloud PostgreSQL qua `/api/*`.
- **Không tin danh tính từ client:** Tuyệt đối không nhận `userId` hoặc `role` từ request body/header/query của client; danh tính luôn giải mã từ cookie `rb_session` (`HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` ở production) đối chiếu bảng `sessions` (`revoked_at IS NULL AND expires_at > NOW()`).
- **Quy tắc thời gian cố định:** Múi giờ `Asia/Ho_Chi_Minh` (`UTC+7`); giờ hoạt động `07:00–21:00` trong cùng ngày; bước `30 phút` (`:00` hoặc `:30`, giây = `0`); thời lượng `30–180 phút`; `start_time < end_time`; khoảng nửa mở `[start_time, end_time)` (hai lịch liền kề được phép); cấm đặt quá khứ (`start_time <= NOW()`); đặt trước tối đa `14 ngày`.
- **Giới hạn & trạng thái:** Tối đa `3` lịch `active` sắp tới (`end_time > NOW()`) cho mỗi `student` (dùng `pg_advisory_xact_lock` theo `user_id`); trạng thái chỉ có `active` | `cancelled` | `revoked` (không xóa cứng); chỉ `active` chiếm phòng; `title` dài `3–100` ký tự (sau trim), `purpose` tối đa `300` ký tự, `reason` thu hồi dài `5–300` ký tự (sau trim); mật khẩu tối thiểu `8` ký tự.
- **Định dạng lỗi thống nhất:** Mọi lỗi API trả `{ error: { code: string, message: string } }` và mọi thao tác bị từ chối (`400`, `401`, `403`, `404`, `409`) không làm thay đổi dữ liệu trong DB.
- **Cô lập test trên Postgres thật:** Vitest chạy qua `TEST_DATABASE_URL` trong schema tạm `test_run_<uuid>` (`search_path` bao gồm `extensions`), dọn bằng `DROP SCHEMA ... CASCADE` ở `afterAll`, không bao giờ chạm schema `public`.

---

## Review Focus

1. **Chuẩn hóa email không phân biệt hoa/thường và khoảng trắng thừa** (`" SV1@RoomBook.edu.vn "` vs `"sv1@roombook.edu.vn"`): Đăng ký trùng phải trả `409`, đăng nhập phải khớp tài khoản hiện có → *khóa bằng test ở Task 2*.
2. **Tham số `:id` không phải UUID hợp lệ** trên `/api/bookings/:id/cancel` và `/revoke` (ví dụ `/api/bookings/abc/cancel`): Phải trả `400 INVALID_BOOKING_ID`, không để Postgres ném `22P02` thành `500` → *khóa bằng test ở Task 5*.
3. **Đụng độ đồng thời giữa `cancel` (sinh viên) và `revoke` (admin)** trên cùng một lịch `active`: Cập nhật có điều kiện `WHERE id = $1 AND status = 'active'` phải đảm bảo đúng 1 thao tác `200` và thao tác còn lại `409 BOOKING_NOT_ACTIVE` → *khóa bằng test ở Task 5*.
4. **Ngày lịch không tồn tại và biên ngày theo múi giờ Việt Nam** (`date=2026-02-30` phải trả `400`; lịch `07:00+07:00` tức `00:00Z` phải xuất hiện đúng ngày Việt Nam khi lọc `GET /api/bookings?date=...`) → *khóa bằng test ở Task 3*.
5. **Cookie phiên hết hạn/bị giả mạo và client cố gửi kèm `userId`/`role` giả** trong body `POST /api/auth/register` hoặc `POST /api/bookings`: Phiên hết hạn/giả phải trả `401`; đăng ký luôn tạo `role = 'student'`; đặt lịch luôn gắn `user_id` của phiên đang đăng nhập → *khóa bằng test ở Task 2 và Task 4*.

---

## Quyền Dịch Vụ Ngoài & Quyết Định Còn Thiếu (Rà Soát Trước Khi Thực Thi)

### 1. Quyền dịch vụ ngoài bắt buộc
| Dịch vụ | Task cần dùng | Quyền / Thông tin cần người dùng cấp hoặc xác thực |
|---|---|---|
| **Supabase Cloud** | Task 1 (nếu dùng Supabase làm `TEST_DATABASE_URL`) & Task 9 | Tài khoản Supabase đã tạo project; chuỗi kết nối PostgreSQL **Session/Transaction Pooler (`DATABASE_URL`)** và mật khẩu DB; quyền chạy SQL migration (Extension `btree_gist`, tạo bảng, bật RLS) và xem Table Editor làm bằng chứng AC-18. |
| **Vercel** | Task 9 | Tài khoản Vercel đã đăng nhập qua **Vercel CLI** (`vercel login`) hoặc kết nối **Vercel MCP**; quyền tạo/link project, set Environment Variables (`DATABASE_URL`, `AUTH_SECRET`, `APP_TIMEZONE`, `NODE_ENV`), và deploy production (`vercel --prod`). |
| **Git / GitHub** *(tùy chọn)* | Khi chốt commit/PR sau này | Hiện kế hoạch **không tạo issue/PR trên GitHub** theo đúng yêu cầu; chỉ cần quyền push/PR nếu sau khi nghiệm thu anh/chị muốn lưu nhánh lên GitHub. |

### 2. Các quyết định nhỏ còn thiếu (nên chốt trước khi vào Task 1)
1. **Mật khẩu cho 3 tài khoản seed (`sv1`, `sv2`, `admin`):** Anh/chị muốn dùng bộ mật khẩu demo cố định để tiện chấm bài (nạp qua `.env` khi chạy `npm run db:seed`, ví dụ `RoomBook@2026` cho sinh viên và `AdminBook@2026` cho admin) hay tự chọn mật khẩu riêng?
2. **Đặt tên project Vercel & URL production:** Dùng tên mặc định (ví dụ `roombook-mvp`) hay tên dự án cụ thể theo lớp/nhóm?
3. **Môi trường `TEST_DATABASE_URL` khi chạy Vitest:** Chạy test tự động bằng schema tạm ngay trên Supabase Cloud project chính (đã thiết kế cô lập `test_run_<uuid>` an toàn) hay anh/chị có sẵn PostgreSQL cài cục bộ trên Windows?
4. **Trạng thái công khai của form Đăng ký trên production:** Giữ mở `POST /api/auth/register` để giảng viên/người chấm tự thử AC-01 trực tiếp trên bản live (khuyến nghị), hay chỉ dùng 3 tài khoản seed?

---

## File Structure (Bản đồ File Dự Kiến)

| Đường dẫn | Hành động | Trách nhiệm duy nhất |
|---|---|---|
| `package.json` | Modify | Thêm dependencies (`hono`, `@hono/node-server`, `pg`), devDependencies (`@types/pg`, `vitest`, `tsx`), scripts (`dev:api`, `db:migrate`, `db:seed`, `test`, `typecheck`). |
| `tsconfig.json`, `tsconfig.server.json` | Modify / Create | Kiểm tra type cho mã server (`server/`, `api/`, `scripts/`, `supabase/`, `tests/`) tách biệt với `tsconfig.app.json`. |
| `vitest.config.ts` | Create | Cấu hình Vitest chạy integration tests Node.js tuần tự theo file và nạp biến môi trường. |
| `.env.example` | Create | Mẫu biến môi trường (`DATABASE_URL`, `TEST_DATABASE_URL`, `AUTH_SECRET`, `APP_TIMEZONE`, `SEED_STUDENT_PASSWORD`, `SEED_ADMIN_PASSWORD`). |
| `supabase/migrations/0001_init_roombook.sql` | Create | DDL chuẩn: `btree_gist`, 4 bảng (`users`, `sessions`, `rooms`, `bookings`), constraints, `excl_active_room_overlap`, indexes, bật RLS. |
| `scripts/migrate.ts` | Create | Chạy `0001_init_roombook.sql` an toàn lên `DATABASE_URL` (hỗ trợ chạy trong schema tùy chọn cho test). |
| `supabase/seed.ts` | Create | Upsert idempotent 3 phòng (`a`, `b`, `c`) và 3 tài khoản mẫu (`sv1`, `sv2`, `admin`). |
| `server/db/pool.ts` | Create | Quản lý `pg.Pool` cho Supabase Cloud (SSL), hỗ trợ `search_path` cho test isolation và helper `withTransaction`. |
| `server/lib/errors.ts` | Create | Chuẩn hóa `AppError` và helper trả JSON `{ error: { code, message } }`. |
| `server/lib/crypto.ts` | Create | Hash/verify mật khẩu bằng `crypto.scrypt` + `timingSafeEqual`, tạo session token 32-byte và `sha256` token hash. |
| `server/lib/time.ts` | Create | Parse/validate ngày `YYYY-MM-DD`, giờ `HH:mm` theo `Asia/Ho_Chi_Minh`, chuyển `TIMESTAMPTZ`, tính biên ngày VN. |
| `server/lib/bookingValidation.ts` | Create | Validate toàn bộ quy tắc nghiệp vụ đặt phòng, hủy phòng, thu hồi phòng và UUID. |
| `server/middleware/auth.ts` | Create | Middleware đọc cookie `rb_session`, xác thực bảng `sessions` + `users`, gắn `currentUser`, helper `requireAuth` và `requireAdmin`. |
| `server/routes/auth.ts` | Create | Các endpoint `/api/auth/register`, `/login`, `/logout`, `/me`. |
| `server/routes/rooms.ts` | Create | Endpoint `GET /api/rooms`. |
| `server/routes/bookings.ts` | Create | Các endpoint `GET /api/bookings`, `GET /api/bookings/me`, `POST /api/bookings`, `POST /api/bookings/:id/cancel`, `POST /api/bookings/:id/revoke`. |
| `server/routes/admin.ts` | Create | Endpoint `GET /api/admin/bookings`. |
| `server/app.ts` | Create | Lắp ráp ứng dụng Hono `/api/*`, global error handler ánh xạ mã lỗi Postgres (`23P01`, `23505`, `22P02`). |
| `server/dev.ts` | Create | Dev server Node.js chạy `server/app.ts` tại `http://localhost:3001` cho phát triển cục bộ. |
| `api/[...route].ts` | Create | Entry point Vercel Serverless Function mount `server/app.ts`. |
| `vercel.json` | Create | Cấu hình rewrite `/api/(.*)` → `/api/[...route]` và SPA fallback cho Vite build. |
| `vite.config.ts` | Modify | Thêm `server.proxy['/api'] = 'http://localhost:3001'` cho dev local. |
| `src/lib/api.ts` | Create | Typed API client (`credentials: 'include'`) gọi tất cả endpoint `/api/*` + chuẩn hóa `ApiError`. |
| `src/lib/time.ts` | Create | Helper ngày/giờ VN trên UI (`getTodayVn`, `shiftDateVn`, danh sách slot 30 phút `07:00–21:00`, tính `colSpan`). |
| `src/components/AuthModal.tsx` | Create | Modal Đăng nhập / Đăng ký khớp design system `.rb-*`. |
| `src/components/BookingModal.tsx` | Create | Modal Đặt phòng mới có prefill phòng/ngày/giờ và hiển thị lỗi server. |
| `src/components/BookingDetailModal.tsx` | Create | Modal Chi tiết lịch: hiển thị thông tin, nút `Hủy lịch` (chủ lịch) hoặc form `Thu hồi lịch` kèm lý do (admin). |
| `src/components/ScheduleView.tsx` | Create | Màn hình `Lịch phòng` thật (bộ lọc phòng, chọn ngày, bảng `07:00–21:00` bước 30p, trạng thái loading/empty/error). |
| `src/components/MyBookingsView.tsx` | Create | Màn hình `Lịch của tôi` với 2 tab `Sắp tới` và `Lịch sử` (hiện rõ lý do thu hồi). |
| `src/components/AdminBookingsView.tsx` | Create | Màn hình `Quản trị` (chỉ admin) lọc theo ngày/phòng/trạng thái và thao tác `Thu hồi`. |
| `src/data.ts` | Modify | Giữ nội dung tĩnh (`features`, `prompts`, ảnh phòng), xóa mảng `bookings` mẫu cố định khỏi luồng lịch. |
| `src/App.tsx`, `src/App.css` | Modify | Giữ 100% layout/style hiện tại, nối auth + rooms + 3 view mới + chuyển link `Lộ trình` xuống footer. |
| `tests/helpers/testDb.ts` | Create | Harness tạo schema tạm `test_run_<uuid>`, chạy migration + seed, dọn sạch ở `afterAll`. |
| `tests/*.test.ts` | Create | Bộ test tự động (`db-schema`, `auth`, `schedule`, `booking-create`, `booking-lifecycle`, `ui-time`). |
| `docs/evidence/mvp-v1-verification.md` | Create | Báo cáo bằng chứng nghiệm thu AC-01 → AC-18 đối chiếu `docs/05-verification-checklist.md`. |

---

## Chi Tiết Các Task Triển Khai

### Task 1: Hạ tầng Supabase PostgreSQL, Migration, Seed & Test Isolation Harness

- **Mục tiêu:** Thiết lập schema PostgreSQL thật cho RoomBook (gồm ràng buộc chống trùng mức DB `excl_active_room_overlap` và bật RLS khóa `anon`), script migrate/seed idempotent, và harness cô lập schema tạm để mọi task backend phía sau chạy test trên PostgreSQL thật mà không đụng dữ liệu `public`.
- **AC ID:** Nền tảng dữ liệu cho toàn bộ **AC-01 → AC-18** (kiểm chứng trực tiếp ràng buộc trùng mức DB cho **AC-06, AC-07, AC-08, AC-15**).
- **Input / Output:**
  - *Input:* Biến môi trường `DATABASE_URL` / `TEST_DATABASE_URL`, `SEED_STUDENT_PASSWORD`, `SEED_ADMIN_PASSWORD`.
  - *Output:* 4 bảng (`users`, `sessions`, `rooms`, `bookings`) trong Postgres kèm `btree_gist`, RLS, 3 phòng seed (`a`, `b`, `c`) và 3 tài khoản seed (`sv1`, `sv2`, `admin`); module `server/db/pool.ts` và `tests/helpers/testDb.ts`.
- **File dự kiến:**
  - Create: `supabase/migrations/0001_init_roombook.sql`, `scripts/migrate.ts`, `supabase/seed.ts`, `server/db/pool.ts`, `server/lib/crypto.ts`, `tsconfig.server.json`, `vitest.config.ts`, `.env.example`, `tests/helpers/testDb.ts`, `tests/db-schema.test.ts`
  - Modify: `package.json`, `tsconfig.json`
- **Phụ thuộc:** Cần có `TEST_DATABASE_URL` trỏ tới Supabase Cloud PostgreSQL (hoặc Postgres local) đã bật quyền tạo schema/extension. Không phụ thuộc task trước.
- **Interfaces:**
  - Consumes: Không có.
  - Produces:
    - `server/lib/crypto.ts`: `hashPassword(password: string): Promise<string>`, `verifyPassword(password: string, storedHash: string): Promise<boolean>`, `generateSessionToken(): string`, `hashSessionToken(token: string): string`
    - `server/db/pool.ts`: `createPool(connectionString: string, schema?: string): Pool`, `getPool(): Pool`, `setPoolForTesting(pool: Pool | null): void`, `withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T>`
    - `scripts/migrate.ts`: `runMigration(pool: Pool, schema?: string): Promise<void>`
    - `supabase/seed.ts`: `seedDatabase(pool: Pool, passwords: { student: string; admin: string }): Promise<{ sv1Id: string; sv2Id: string; adminId: string }>`
    - `tests/helpers/testDb.ts`: `setupTestDatabase(): Promise<{ pool: Pool; schema: string; users: { sv1Id: string; sv2Id: string; adminId: string }; cleanup: () => Promise<void> }>`
- **Cách kiểm tra & Bước thực hiện:**
  - [ ] **Step 1: Cài đặt dependencies & cấu hình TypeScript/Vitest**
    - Cập nhật `package.json` thêm `hono`, `@hono/node-server`, `pg` (dependencies) và `@types/pg`, `vitest`, `tsx` (devDependencies); thêm scripts `"test": "vitest run"`, `"db:migrate": "tsx scripts/migrate.ts"`, `"db:seed": "tsx supabase/seed.ts"`, `"dev:api": "tsx watch server/dev.ts"`, `"typecheck": "tsc -b"`. Tạo `tsconfig.server.json` (include `server`, `api`, `scripts`, `supabase`, `tests`) và thêm reference vào `tsconfig.json`. Tạo `vitest.config.ts` và `.env.example`.
  - [ ] **Step 2: Viết failing test `tests/db-schema.test.ts`**
    - Kiểm tra 4 assertions trên schema tạm: (1) tồn tại đủ 4 bảng với `relrowsecurity = true` trong `pg_class`; (2) `seedDatabase` chạy 2 lần liên tiếp (idempotent) vẫn giữ đúng 3 phòng (`a`, `b`, `c`) và 3 user; (3) insert 2 booking `active` trùng khung `09:00–10:00` và `09:30–10:30` cùng phòng `a` ném mã lỗi Postgres `23P01`; (4) insert 2 booking `active` liền kề `09:00–10:00` và `10:00–11:00` thành công, và booking `revoked` thiếu `revoke_reason` bị từ chối bởi constraint `chk_booking_revoke_fields` (`23514`).
  - [ ] **Step 3: Chạy test xác nhận fail**
    - Run: `npx vitest run tests/db-schema.test.ts`
    - Expected: FAIL vì chưa có `testDb.ts`, migration SQL và `pool.ts`.
  - [ ] **Step 4: Cài đặt SQL migration, crypto, pool, migrate, seed và testDb**
    - Viết `supabase/migrations/0001_init_roombook.sql` đúng DDL ở Mục 5 của spec (bật `btree_gist`, 4 bảng, `chk_booking_time_order`, `chk_booking_revoke_fields`, `excl_active_room_overlap`, 3 indexes, `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`).
    - Cài đặt `server/lib/crypto.ts` (`scrypt` salt 16-byte + `timingSafeEqual`, `randomBytes(32).toString('base64url')`, SHA-256 hex).
    - Cài đặt `server/db/pool.ts` (tự động set `search_path` nếu truyền `schema`, cấu hình SSL phù hợp Supabase pooler).
    - Cài đặt `scripts/migrate.ts`, `supabase/seed.ts` (upsert theo `id` cho phòng và `email` cho user), và `tests/helpers/testDb.ts` (tạo schema `test_run_<uuid>` với `SET search_path TO test_run_<uuid>, extensions, public`, chạy migration + seed, `cleanup()` chạy `DROP SCHEMA IF EXISTS ... CASCADE` và `pool.end()`).
  - [ ] **Step 5: Chạy test xác nhận pass & commit**
    - Run: `npx vitest run tests/db-schema.test.ts && npm run typecheck`
    - Expected: 4/4 tests PASS, `tsc -b` exit code `0`, không còn schema `test_run_*` sót lại.
    - Commit: `git add -A && git commit -m "feat: add Supabase Postgres schema, migration, seed, and test DB harness"`
- **Bằng chứng:** Kết quả chạy `vitest run tests/db-schema.test.ts` (4/4 pass chứng minh `23P01`, `23514`, RLS `true`, seed idempotent) + kết quả `tsc -b` không lỗi.
- **Điều kiện chuyển nghiệm thu:** Toàn bộ test schema pass trên PostgreSQL thật, schema tạm được dọn sạch tự động, `npm run typecheck` xanh.

---

### Task 2: Module Auth & Thu hồi Phiên (`/api/auth/*`)

- **Mục tiêu:** Triển khai đầy đủ đăng ký (`student`), đăng nhập, kiểm tra phiên (`/me`) và đăng xuất thu hồi phiên trên server (`/logout`) dùng `HttpOnly` cookie, khóa chặt Review Focus #1 (chuẩn hóa email) và #5 (cookie hết hạn/giả mạo, chặn nâng quyền `role` từ client).
- **AC ID:** **AC-01, AC-02** (và nền tảng xác thực cho **AC-03 → AC-17**).
- **Input / Output:**
  - *Input:* HTTP `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` kèm cookie `rb_session`.
  - *Output:* Response JSON `{ user }` hoặc `{ error: { code, message } }`, header `Set-Cookie: rb_session=...; HttpOnly; SameSite=Lax; Path=/`, bản ghi thật trong `users` và `sessions`.
- **File dự kiến:**
  - Create: `server/lib/errors.ts`, `server/middleware/auth.ts`, `server/routes/auth.ts`, `server/app.ts`, `tests/auth.test.ts`
- **Phụ thuộc:** Task 1 (`server/db/pool.ts`, `server/lib/crypto.ts`, `tests/helpers/testDb.ts`).
- **Interfaces:**
  - Consumes: `getPool()`, `hashPassword()`, `verifyPassword()`, `generateSessionToken()`, `hashSessionToken()`, `setupTestDatabase()`.
  - Produces:
    - `server/lib/errors.ts`: `AppError(status: number, code: string, message: string)`, `errorResponse(c, err)`
    - `server/middleware/auth.ts`: `type AuthUser = { id: string; email: string; name: string; role: 'student' | 'admin' }`, `attachSession`, `requireAuth`, `requireAdmin`, `SESSION_COOKIE_NAME = 'rb_session'`
    - `server/app.ts`: `createApp(): Hono` (mount `/api/auth`, error handler toàn cục)
- **Cách kiểm tra & Bước thực hiện:**
  - [ ] **Step 1: Viết failing test `tests/auth.test.ts`**
    - Test AC-01: `POST /api/auth/register` với `{ email: "  NewUser@RoomBook.edu.vn ", name: "Minh", password: "Password123", role: "admin" }` trả `201`, cookie `HttpOnly`, `user.email === "newuser@roombook.edu.vn"`, `user.role === "student"` (phớt lờ `role: "admin"` từ client — Review Focus #5); đăng ký lại cùng email khác chữ hoa (`newuser@roombook.edu.vn`) trả `409 EMAIL_EXISTS` (Review Focus #1).
    - Test validation: mật khẩu `< 8` ký tự hoặc email sai định dạng trả `400`, DB không tăng dòng `users`.
    - Test login & `/me`: `POST /api/auth/login` bằng `"SV1@ROOMBOOK.EDU.VN"` trả `200` + cookie; `GET /api/auth/me` với cookie trả `200` khớp `sv1`; sai mật khẩu trả `401`.
    - Test AC-02 (thu hồi phiên): `POST /api/auth/logout` trả `200`, DB có `sessions.revoked_at IS NOT NULL`; dùng lại đúng cookie cũ gọi `GET /api/auth/me` trả `401 UNAUTHORIZED`.
    - Test Review Focus #5: cookie giả mạo (`rb_session=fake-token`) và cookie có `expires_at` quá khứ trong DB đều trả `401`.
  - [ ] **Step 2: Chạy test xác nhận fail**
    - Run: `npx vitest run tests/auth.test.ts`
    - Expected: FAIL vì chưa có `server/app.ts` và `server/routes/auth.ts`.
  - [ ] **Step 3: Cài đặt `errors.ts`, `middleware/auth.ts`, `routes/auth.ts`, `app.ts`**
    - `server/routes/auth.ts`: chuẩn hóa `email = email.trim().toLowerCase()`, validate `name` (2–80 ký tự), `password` (≥ 8 ký tự), hạn phiên `7 ngày`, set cookie `Secure` khi `process.env.NODE_ENV === 'production'`, `logout` cập nhật `UPDATE sessions SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL` và xóa cookie `Max-Age=0`.
    - `server/middleware/auth.ts`: truy vấn `sessions JOIN users` với điều kiện `token_hash = $1 AND revoked_at IS NULL AND expires_at > NOW()`.
  - [ ] **Step 4: Chạy test xác nhận pass & commit**
    - Run: `npx vitest run tests/auth.test.ts && npm run typecheck`
    - Expected: Toàn bộ test Auth PASS, `tsc -b` exit code `0`.
    - Commit: `git add server tests/auth.test.ts && git commit -m "feat: implement session-based auth and session revocation API"`
- **Bằng chứng:** Log Vitest `tests/auth.test.ts` chứng minh `201/200/400/401/409`, `Set-Cookie: HttpOnly`, `sessions.revoked_at` được ghi nhận, và dùng lại cookie sau logout bị `401`.
- **Điều kiện chuyển nghiệm thu:** Tất cả test AC-01, AC-02 và Review Focus #1, #5 pass; không có mật khẩu plaintext lưu trong DB; không có endpoint nào tin `userId`/`role` từ client.

---

### Task 3: Module Danh Sách Phòng & Xem Lịch Công Khai (`/api/rooms`, `/api/bookings`)

- **Mục tiêu:** Cung cấp API đọc danh sách phòng thật từ DB và xem lịch phòng `active` theo ngày (`Asia/Ho_Chi_Minh`) + lọc phòng, ẩn thông tin nhạy cảm với khách công khai nhưng gắn cờ `isOwner` khi đã đăng nhập, xử lý đúng biên ngày VN và ngày không hợp lệ (Review Focus #4).
- **AC ID:** **AC-04, AC-05** (tải lại đọc dữ liệu thật từ API, lọc theo phòng/ngày không lẫn dữ liệu).
- **Input / Output:**
  - *Input:* `GET /api/rooms`; `GET /api/bookings?date=YYYY-MM-DD&roomId=all|a|b|c` (tùy chọn cookie `rb_session`).
  - *Output:* `{ rooms: RoomDto[] }`; `{ date, timezone: 'Asia/Ho_Chi_Minh', bookings: PublicBookingDto[] }` (không trả `ownerEmail` cho người không có quyền).
- **File dự kiến:**
  - Create: `server/lib/time.ts`, `server/routes/rooms.ts`, `server/routes/bookings.ts`, `tests/schedule.test.ts`
  - Modify: `server/app.ts` (mount `/api/rooms` và `/api/bookings`)
- **Phụ thuộc:** Task 1 (`pool.ts`, seed rooms), Task 2 (`attachSession`, `createApp`).
- **Interfaces:**
  - Consumes: `getPool()`, `attachSession`, `AppError`, `createApp()`.
  - Produces:
    - `server/lib/time.ts`: `APP_TIMEZONE = 'Asia/Ho_Chi_Minh'`, `parseVnDateBounds(dateStr: string): { date: string; startUtc: Date; endUtc: Date }`, `parseVnSlotToUtc(dateStr: string, timeStr: string): Date`, `formatVnDate(d: Date): string`, `formatVnTime(d: Date): string`, `getTodayVnDate(now?: Date): string`
    - `server/routes/bookings.ts`: `type PublicBookingDto = { id: string; roomId: string; roomName: string; title: string; purpose: string; date: string; startTime: string; endTime: string; startIso: string; endIso: string; status: 'active' | 'cancelled' | 'revoked'; isOwner: boolean; ownerName?: string }`
- **Cách kiểm tra & Bước thực hiện:**
  - [ ] **Step 1: Viết failing test `tests/schedule.test.ts`**
    - Test `GET /api/rooms`: trả `200`, đúng 3 phòng (`Phòng A` 6 chỗ, `Phòng B` 10 chỗ, `Phòng C` 4 chỗ) từ DB.
    - Test AC-05 & Review Focus #4: chèn lịch trực tiếp ở DB cho Phòng A (`07:00–08:00+07:00`, tức `00:00Z`), Phòng B (`10:00–11:00+07:00`), 1 lịch `cancelled` ở Phòng A (`13:00–14:00+07:00`), và 1 lịch ngày hôm sau. Gọi `GET /api/bookings?date=<ngày>&roomId=all` trả đúng 2 lịch `active` của ngày đó (không gồm lịch `cancelled`, không gồm ngày hôm sau, không lộ `email` chủ lịch). Gọi `?roomId=a` chỉ trả 1 lịch Phòng A (kể cả lịch biên `07:00+07:00`).
    - Test `isOwner`: gọi với cookie của `sv1` thì lịch của `sv1` có `isOwner: true`, lịch của `sv2` có `isOwner: false`.
    - Test ngày/phòng sai (Review Focus #4): `date=2026-02-30`, `date=invalid`, hoặc `roomId=z` trả `400 INVALID_QUERY`.
  - [ ] **Step 2: Chạy test xác nhận fail**
    - Run: `npx vitest run tests/schedule.test.ts`
    - Expected: FAIL vì chưa có route `/api/rooms` và `/api/bookings`.
  - [ ] **Step 3: Cài đặt `server/lib/time.ts`, `server/routes/rooms.ts`, phần GET của `server/routes/bookings.ts`, mount vào `server/app.ts`**
    - `parseVnDateBounds` kiểm tra regex `^\d{4}-\d{2}-\d{2}$` **và** kiểm tra round-trip năm/tháng/ngày thực tế (loại `2026-02-30`), tính `[YYYY-MM-DDT00:00:00+07:00, nextDayT00:00:00+07:00)`.
    - Truy vấn `bookings JOIN rooms` lọc `status = 'active' AND start_time >= $startUtc AND start_time < $endUtc`, sắp xếp `ORDER BY start_time ASC`.
  - [ ] **Step 4: Chạy test xác nhận pass & commit**
    - Run: `npx vitest run tests/schedule.test.ts && npm run typecheck`
    - Expected: Toàn bộ test PASS, `tsc -b` exit code `0`.
    - Commit: `git add server tests/schedule.test.ts && git commit -m "feat: add public rooms and timezone-safe schedule query APIs"`
- **Bằng chứng:** Log Vitest `tests/schedule.test.ts` chứng minh lọc đúng phòng/ngày theo `Asia/Ho_Chi_Minh`, loại lịch `cancelled`, gắn đúng `isOwner`, từ chối `2026-02-30` với `400`.
- **Điều kiện chuyển nghiệm thu:** Toàn bộ test Task 3 pass, không đọc dữ liệu từ `src/data.ts`, response công khai không rò rỉ email/passwordHash.

---

### Task 4: Module Đặt Phòng, Validate Thời Gian, Chống Trùng Đồng Thời & `Lịch Của Tôi`

- **Mục tiêu:** Triển khai `POST /api/bookings` với đầy đủ quy tắc nghiệp vụ, khóa chống trùng đồng thời bằng PostgreSQL `excl_active_room_overlap` + `pg_advisory_xact_lock` cho trần 3 lịch `active` của sinh viên, và `GET /api/bookings/me` cho tab `Sắp tới` / `Lịch sử`.
- **AC ID:** **AC-03, AC-06, AC-07, AC-08, AC-09, AC-10, AC-11, AC-15** (cộng nền tảng dữ liệu cho **AC-04**).
- **Input / Output:**
  - *Input:* `POST /api/bookings` body `{ roomId, date, startTime, endTime, title, purpose? }` (yêu cầu cookie `rb_session`); `GET /api/bookings/me?scope=upcoming|history`.
  - *Output:* `201 { booking }` hoặc `400/401/404/409 { error }`; `200 { bookings }` kèm thông tin thu hồi (`revokeReason`, `revokedAt`, `revokedByName`) cho `/me`.
- **File dự kiến:**
  - Create: `server/lib/bookingValidation.ts`, `tests/booking-create.test.ts`
  - Modify: `server/routes/bookings.ts`, `server/app.ts`
- **Phụ thuộc:** Task 2 (`requireAuth`), Task 3 (`server/lib/time.ts`, `server/routes/bookings.ts`).
- **Interfaces:**
  - Consumes: `withTransaction`, `requireAuth`, `parseVnSlotToUtc`, `parseVnDateBounds`, `formatVnDate`, `formatVnTime`, `AppError`.
  - Produces:
    - `server/lib/bookingValidation.ts`: `validateCreateBookingInput(body: unknown, now?: Date): ValidatedBookingInput`, `isValidUuid(id: string): boolean`, `validateRevokeReason(reason: unknown): string`
    - `POST /api/bookings` & `GET /api/bookings/me` trên `server/routes/bookings.ts`
- **Cách kiểm tra & Bước thực hiện:**
  - [ ] **Step 1: Viết failing test `tests/booking-create.test.ts`**
    - Chọn ngày hợp lệ = ngày mai theo `Asia/Ho_Chi_Minh`.
    - Test AC-03 + Review Focus #5: `sv1` đặt Phòng A `09:00–10:00` (cố tình gửi kèm `userId: sv2Id` trong body) → trả `201`, bản ghi DB lưu đúng `user_id = sv1Id`, `status = 'active'`; chưa đăng nhập gọi `POST /api/bookings` trả `401`.
    - Test AC-06 (trùng giao 1 phần): `sv2` đặt Phòng A `09:30–10:30` → `409 BOOKING_CONFLICT`, số lượng dòng `bookings` không đổi.
    - Test AC-07 (trùng hoàn toàn / bao chứa): đặt Phòng A `08:30–10:30` → `409 BOOKING_CONFLICT`, DB không đổi.
    - Test AC-08 (liền kề): `sv2` đặt Phòng A `10:00–11:00` → `201` thành công.
    - Test AC-09 (khác phòng cùng giờ): `sv2` đặt Phòng B `09:00–10:00` → `201` thành công.
    - Test AC-10 (dữ liệu sai): `start >= end`, bước `09:15`, ngoài giờ `06:30–07:30` hoặc `20:30–21:30`, thời lượng `210 phút` (>3 giờ), ngày quá khứ (hôm qua), quá `14 ngày` (ngày +15), `title` < 3 ký tự → tất cả trả `400`, DB không đổi; `roomId: "unknown"` → `404`.
    - Test AC-11 (giới hạn 3 lịch `active` sắp tới): `sv1` đặt đủ 3 lịch hợp lệ → lịch thứ 4 trả `409 BOOKING_LIMIT_REACHED`, DB vẫn chỉ có 3 lịch `active` của `sv1`.
    - Test AC-15 (đồng thời thật): dùng `Promise.all` gửi song song 2 request từ `sv1` và `sv2` cùng đặt Phòng C `14:00–15:00` → kết quả sắp xếp status là `[201, 409]`, truy vấn DB xác nhận đúng `1` bản ghi `active` ở Phòng C `14:00–15:00`.
    - Test đồng thời giới hạn 3 lịch: `sv2` đã có 2 lịch active, bắn `Promise.all` 2 request đặt 2 khung giờ khác nhau → đúng `[201, 409]`, tổng lịch active của `sv2` đúng bằng `3`.
    - Test `GET /api/bookings/me`: `scope=upcoming` chỉ trả lịch `active` chưa kết thúc của chính người gọi; `scope=history` trả lịch đã qua / `cancelled` / `revoked`.
  - [ ] **Step 2: Chạy test xác nhận fail**
    - Run: `npx vitest run tests/booking-create.test.ts`
    - Expected: FAIL vì chưa có `POST /api/bookings` và `GET /api/bookings/me`.
  - [ ] **Step 3: Cài đặt `bookingValidation.ts` và thêm `POST /api/bookings`, `GET /api/bookings/me` vào `server/routes/bookings.ts`**
    - Validate toàn bộ quy tắc trong `validateCreateBookingInput` trước khi mở transaction.
    - Trong `withTransaction`: kiểm tra phòng tồn tại (`404`); nếu `user.role === 'student'`, chạy `SELECT pg_advisory_xact_lock(hashtext($1))` theo `user.id`, đếm `COUNT(*)` lịch `status = 'active' AND end_time > NOW()` (nếu `>= 3` ném `AppError(409, 'BOOKING_LIMIT_REACHED', ...)`).
    - Chạy `INSERT INTO bookings ... RETURNING *`; bắt mã lỗi Postgres `23P01` chuyển thành `AppError(409, 'BOOKING_CONFLICT', ...)`.
  - [ ] **Step 4: Chạy test xác nhận pass & commit**
    - Run: `npx vitest run tests/booking-create.test.ts && npm run typecheck`
    - Expected: Toàn bộ test (bao gồm 2 bài test `Promise.all` đồng thời) PASS, `tsc -b` exit code `0`.
    - Commit: `git add server tests/booking-create.test.ts && git commit -m "feat: implement room booking creation, validation, concurrency lock, and my-bookings API"`
- **Bằng chứng:** Log Vitest `tests/booking-create.test.ts` chứng minh rõ kết quả `[201, 409]` cho test đồng thời (AC-15), chặn lịch thứ 4 (AC-11), cho phép liền kề (AC-08) và từ chối mọi input sai (AC-10) mà DB không đổi.
- **Điều kiện chuyển nghiệm thu:** Tất cả test AC-03, AC-06..AC-11, AC-15 pass ổn định trong 3 lần chạy liên tiếp (`vitest run tests/booking-create.test.ts`).

---

### Task 5: Module Quyền Sở Hữu, Hủy Lịch & Quản Trị Thu Hồi (`cancel`, `revoke`, `admin/bookings`)

- **Mục tiêu:** Hoàn thiện vòng đời trạng thái lịch: chủ lịch tự hủy trước giờ bắt đầu, chặn người khác hủy (`403`), admin xem toàn bộ lịch và thu hồi kèm lý do bắt buộc (`5–300` ký tự), giải phóng khung giờ đặt lại ngay, và xử lý sạch UUID lỗi + race condition `cancel` vs `revoke` (Review Focus #2 & #3).
- **AC ID:** **AC-12, AC-13, AC-14, AC-16, AC-17**.
- **Input / Output:**
  - *Input:* `POST /api/bookings/:id/cancel`; `POST /api/bookings/:id/revoke` với `{ reason }`; `GET /api/admin/bookings?date=&roomId=&status=`.
  - *Output:* `200 { booking }` với trạng thái mới (`cancelled` / `revoked`) hoặc `400/401/403/404/409`; `200 { bookings }` kèm `ownerName`, `ownerEmail`, `revokeReason`, `revokedByName` cho admin.
- **File dự kiến:**
  - Create: `server/routes/admin.ts`, `tests/booking-lifecycle.test.ts`
  - Modify: `server/routes/bookings.ts`, `server/app.ts`
- **Phụ thuộc:** Task 2 (`requireAuth`, `requireAdmin`), Task 4 (`POST /api/bookings`, `isValidUuid`, `validateRevokeReason`).
- **Interfaces:**
  - Consumes: `withTransaction`, `getPool`, `requireAuth`, `requireAdmin`, `isValidUuid`, `validateRevokeReason`, `parseVnDateBounds`, `AppError`.
  - Produces:
    - `POST /api/bookings/:id/cancel`
    - `POST /api/bookings/:id/revoke`
    - `GET /api/admin/bookings` (trả `AdminBookingDto` gồm `ownerName`, `ownerEmail`, `revokedByName`, `revokedAt`, `revokeReason`)
- **Cách kiểm tra & Bước thực hiện:**
  - [ ] **Step 1: Viết failing test `tests/booking-lifecycle.test.ts`**
    - Test AC-13 (sai quyền hủy): `sv1` đặt Phòng A `09:00–10:00`; `sv2` gọi `POST /api/bookings/:id/cancel` → `403 FORBIDDEN`, DB giữ `status = 'active'` và `cancelled_at IS NULL`.
    - Test AC-12 & AC-14 (chủ hủy & đặt lại): `sv1` gọi `cancel` → `200`, DB cập nhật `status = 'cancelled'`, `cancelled_at IS NOT NULL`; `GET /api/bookings` không còn lịch đó; `sv2` đặt lại đúng Phòng A `09:00–10:00` → `201` (bản ghi cũ vẫn còn nguyên trong DB với `cancelled`).
    - Test chặn hủy khi đã quá giờ bắt đầu hoặc đã hủy: trả `409`.
    - Test AC-17 (sai quyền thu hồi & thiếu lý do): `sv1` gọi `POST /api/bookings/:id/revoke` → `403 FORBIDDEN`, DB không đổi; `admin` gọi `revoke` với `reason: "   "` hoặc `"ngắn"` (< 5 ký tự) → `400 INVALID_REVOKE_REASON`, DB không đổi.
    - Test AC-16 (admin thu hồi thành công & đặt lại): `admin` gọi `revoke` với `reason: "Bảo trì máy chiếu đột xuất"` → `200`, DB lưu `status = 'revoked'`, `revoked_by = adminId`, `revoked_at`, `revoke_reason`; `sv2` gọi `GET /api/bookings/me?scope=history` thấy rõ `revokeReason` và `revokedByName`; đặt lại đúng khung giờ đó → `201`.
    - Test `GET /api/admin/bookings`: `sv1` gọi → `403`; `admin` gọi lọc theo `status=revoked` trả đúng lịch đã thu hồi kèm `ownerEmail`.
    - Test Review Focus #2 (malformed UUID): `POST /api/bookings/not-a-uuid/cancel` và `/revoke` trả `400 INVALID_BOOKING_ID`.
    - Test Review Focus #3 (race `cancel` vs `revoke`): `sv1` hủy và `admin` thu hồi cùng lúc qua `Promise.all` trên cùng 1 lịch `active` → kết quả status là `[200, 409]` và trạng thái cuối trong DB nhất quán (hoặc `cancelled` không có `revoke_reason`, hoặc `revoked` có đủ `revoke_reason` và `cancelled_at IS NULL`).
  - [ ] **Step 2: Chạy test xác nhận fail**
    - Run: `npx vitest run tests/booking-lifecycle.test.ts`
    - Expected: FAIL vì chưa có `/cancel`, `/revoke`, `/api/admin/bookings`.
  - [ ] **Step 3: Cài đặt `/cancel`, `/revoke` trong `server/routes/bookings.ts` và `server/routes/admin.ts`, mount vào `server/app.ts`**
    - Kiểm tra `isValidUuid(id)` trước khi truy vấn DB (`400 INVALID_BOOKING_ID`).
    - Trong `cancel`: dùng `SELECT ... FOR UPDATE` trong transaction (hoặc cập nhật nguyên tử `WHERE id = $1 AND status = 'active' AND start_time > NOW()`) sau khi xác nhận `row.user_id === currentUser.id` (`403` nếu khác chủ, `404` nếu không tồn tại, `409` nếu không còn `active` hoặc đã đến giờ bắt đầu).
    - Trong `revoke`: validate `reason` (`5–300` ký tự sau trim → `400`), kiểm tra `requireAdmin` (`403`), cập nhật nguyên tử trong transaction chỉ khi `status = 'active' AND end_time > NOW()` (`409` nếu đã kết thúc hoặc đã đổi trạng thái).
  - [ ] **Step 4: Chạy toàn bộ backend test suite & commit**
    - Run: `npx vitest run && npm run typecheck`
    - Expected: 100% tests across `db-schema`, `auth`, `schedule`, `booking-create`, `booking-lifecycle` PASS.
    - Commit: `git add server tests/booking-lifecycle.test.ts && git commit -m "feat: implement booking cancel, admin revoke with reason, and admin listing APIs"`
- **Bằng chứng:** Log toàn bộ bộ test Vitest backend (AC-01 → AC-17 trừ phần UI/deploy) đều PASS, gồm cả bằng chứng `[200, 409]` cho race `cancel` vs `revoke` và `403` khi sinh viên hủy chéo / tự thu hồi.
- **Điều kiện chuyển nghiệm thu:** Toàn bộ API REST trong Mục 6 của spec đã hoàn thiện và pass 100% test tự động trên Postgres thật.

---

### Task 6: Lớp Kết Nối API Frontend, Vercel Entry, Local Dev Proxy & Modal Đăng Nhập

- **Mục tiêu:** Đấu nối kiến trúc Vercel Serverless Function (`api/[...route].ts`, `vercel.json`) + Vite dev proxy, tạo API client và helper múi giờ VN cho frontend, đồng thời cập nhật Header & Overview giữ nguyên thiết kế hiện tại để hiển thị trạng thái đăng nhập thật và danh sách phòng từ API.
- **AC ID:** **AC-01, AC-02** (giao diện đăng ký/đăng nhập/đăng xuất thật), **AC-04** (phòng học đọc từ API).
- **Input / Output:**
  - *Input:* API `/api/auth/*`, `/api/rooms` từ Task 2–3; giao diện gốc `src/App.tsx`, `src/App.css`.
  - *Output:* `api/[...route].ts`, `vercel.json`, `server/dev.ts`, `src/lib/api.ts`, `src/lib/time.ts`, `src/components/AuthModal.tsx`; Header hiện `Đăng nhập` hoặc avatar tên + vai trò + `Đăng xuất`; link `Lộ trình` chuyển xuống footer.
- **File dự kiến:**
  - Create: `api/[...route].ts`, `server/dev.ts`, `vercel.json`, `src/lib/api.ts`, `src/lib/time.ts`, `src/components/AuthModal.tsx`, `tests/ui-time.test.ts`
  - Modify: `vite.config.ts`, `src/App.tsx`, `src/App.css`
- **Phụ thuộc:** Task 2 & Task 3.
- **Interfaces:**
  - Consumes: `createApp()` (`server/app.ts`), các endpoint `/api/auth/*` và `/api/rooms`.
  - Produces:
    - `src/lib/api.ts`: `api.auth.{me,login,register,logout}`, `api.rooms.list`, `api.bookings.{list,mine,create,cancel,revoke}`, `api.admin.listBookings`, `ApiError`
    - `src/lib/time.ts`: `TIME_SLOTS_30M: string[]` (`"07:00"` .. `"20:30"`), `END_TIME_OPTIONS: string[]` (`"07:30"` .. `"21:00"`), `getTodayVn(): string`, `shiftDateVn(date: string, deltaDays: number): string`, `calcSlotSpan(startTime: string, endTime: string): number`, `isSlotInPastVn(date: string, time: string, now?: Date): boolean`
    - `src/components/AuthModal.tsx`: `<AuthModal open onClose onAuthenticated initialMode? />`
- **Cách kiểm tra & Bước thực hiện:**
  - [ ] **Step 1: Viết failing unit test `tests/ui-time.test.ts`**
    - Kiểm tra `TIME_SLOTS_30M` bắt đầu `"07:00"`, kết thúc `"20:30"` (28 slot); `calcSlotSpan("09:00", "10:30") === 3`; `shiftDateVn("2026-12-31", 1) === "2027-01-01"`; `isSlotInPastVn` đánh giá đúng theo múi giờ `+07:00`.
  - [ ] **Step 2: Chạy test xác nhận fail**
    - Run: `npx vitest run tests/ui-time.test.ts`
    - Expected: FAIL vì chưa có `src/lib/time.ts`.
  - [ ] **Step 3: Cài đặt `src/lib/time.ts`, `src/lib/api.ts`, Vercel/Vite wiring, `AuthModal.tsx` và nối vào `src/App.tsx`**
    - Tạo `api/[...route].ts` export handler tương thích Vercel Node runtime gọi `createApp()`.
    - Tạo `vercel.json` rewrite `/api/(.*)` → `/api/[...route]` và fallback SPA `/(.*)` → `/index.html`.
    - Tạo `server/dev.ts` chạy `serve({ fetch: createApp().fetch, port: 3001 })` và thêm `server.proxy['/api']` vào `vite.config.ts`.
    - Tạo `AuthModal.tsx` (2 tab `Đăng nhập` / `Đăng ký`, đóng bằng `Escape` hoặc bấm nền ngoài, báo lỗi trực tiếp từ `ApiError.message`).
    - Cập nhật `src/App.tsx`: gọi `api.auth.me()` và `api.rooms.list()` khi mount; giữ nguyên hero/value-prop/room-cards/bento/3-step và GSAP; cập nhật Header nav thành `Tổng quan | Phòng học | Lịch phòng | Lịch của tôi | Quản trị (nếu admin)` và giữ `Lộ trình` ở footer; thêm nút `Đăng nhập` / menu avatar (`Tên`, badge `Sinh viên`/`Quản trị`, nút `Đăng xuất`).
    - Thêm CSS modal/dropdown khớp design token (`--navy`, `--surface-low`, `--border-hair`, `--slate`) vào cuối `src/App.css`.
  - [ ] **Step 4: Kiểm tra test, lint, build & thử luồng Auth local**
    - Run: `npx vitest run tests/ui-time.test.ts && npm run lint && npm run build`
    - Chạy song song `npm run dev:api` và `npm run dev`, kiểm tra trên trình duyệt: đăng nhập `sv1`, reload F5 vẫn giữ phiên (`GET /api/auth/me` `200`), bấm `Đăng xuất` mất phiên và `GET /api/auth/me` trả `401`.
    - Commit: `git add api server/dev.ts vercel.json vite.config.ts src tests/ui-time.test.ts && git commit -m "feat: wire Vercel API entry, frontend API client, and auth UI"`
- **Bằng chứng:** Log `vitest`, `oxlint`, `npm run build` xanh; ảnh chụp/network log trình duyệt cho `POST /api/auth/login` (`200`), reload `GET /api/auth/me` (`200`), `POST /api/auth/logout` (`200`).
- **Điều kiện chuyển nghiệm thu:** UI `Tổng quan` và Header giữ nguyên phong cách thiết kế gốc, không còn lỗi console/lint/build, đăng nhập & đăng xuất thật hoạt động xuyên suốt reload.

---

### Task 7: Giao Diện `Lịch Phòng` Thật (`07:00–21:00`), Modal Đặt Phòng & Modal Chi Tiết / Hủy / Thu Hồi

- **Mục tiêu:** Thay thế hoàn toàn bảng lịch mẫu tĩnh `08:00–12:00` ngày `02/12/2026` bằng `ScheduleView` đọc dữ liệu thật từ `/api/bookings` với bộ chọn ngày, khung `07:00–21:00` bước `30 phút`, gộp ô `colSpan`, kèm `BookingModal` đặt phòng và `BookingDetailModal` xem/hủy/thu hồi ngay tại bảng lịch.
- **AC ID:** **AC-03, AC-04, AC-05, AC-06, AC-08, AC-09, AC-10, AC-12, AC-16** (trải nghiệm người dùng đầu-cuối trên UI).
- **Input / Output:**
  - *Input:* Danh sách phòng từ API, `currentUser`, `selectedDate`, `roomFilter`; tương tác bấm ô trống / bấm ô lịch / bấm nút `Đặt phòng`.
  - *Output:* Tạo lịch (`POST /api/bookings`), hủy lịch (`POST /cancel`), thu hồi lịch (`POST /revoke`) và tự động reload lưới lịch ngay lập tức; hiển thị đủ 4 trạng thái `loading`, `empty`, `error`, `success`.
- **File dự kiến:**
  - Create: `src/components/ScheduleView.tsx`, `src/components/BookingModal.tsx`, `src/components/BookingDetailModal.tsx`
  - Modify: `src/App.tsx`, `src/App.css`, `src/data.ts` (xóa mảng `bookings` mẫu cố định; giữ `features`, `prompts`, map ảnh phòng)
- **Phụ thuộc:** Task 4, Task 5, Task 6 (`src/lib/api.ts`, `src/lib/time.ts`, `AuthModal`).
- **Interfaces:**
  - Consumes: `api.bookings.{list,create,cancel,revoke}`, `TIME_SLOTS_30M`, `END_TIME_OPTIONS`, `getTodayVn`, `shiftDateVn`, `calcSlotSpan`, `isSlotInPastVn`.
  - Produces:
    - `<ScheduleView rooms currentUser initialRoomFilter onRequireAuth />`
    - `<BookingModal open rooms defaultRoomId defaultDate defaultStartTime onClose onCreated />`
    - `<BookingDetailModal booking currentUser onClose onChanged />`
- **Cách kiểm tra & Bước thực hiện:**
  - [ ] **Step 1: Xóa bỏ dữ liệu lịch mẫu khỏi `src/data.ts` và thiết kế lưới 30 phút**
    - Gỡ `export const bookings = [...]` khỏi `src/data.ts` (đảm bảo TypeScript báo lỗi nếu bất kỳ nơi nào còn dùng dữ liệu giả).
  - [ ] **Step 2: Cài đặt `BookingModal.tsx` và `BookingDetailModal.tsx`**
    - `BookingModal`: chọn phòng, ngày (`min={today}`, `max={+14d}`), giờ bắt đầu (`TIME_SLOTS_30M`), giờ kết thúc (`END_TIME_OPTIONS`), tiêu đề (`3–100` ký tự), mục đích (`≤ 300` ký tự); submit gọi `api.bookings.create()`, hiển thị lỗi `400`/`409` rõ ràng ngay trong modal mà không đóng modal để người dùng sửa.
    - `BookingDetailModal`: hiển thị phòng, ngày, khung giờ, tiêu đề, mục đích, nhãn `Của tôi`; nếu `booking.isOwner` và chưa qua `startTime` thì hiện nút `Hủy lịch` (có xác nhận); nếu `currentUser?.role === 'admin'` thì hiện khung nhập `Lý do thu hồi` (bắt buộc `5–300` ký tự) và nút `Thu hồi lịch`.
  - [ ] **Step 3: Cài đặt `ScheduleView.tsx` và gắn vào `src/App.tsx`**
    - Giữ nguyên `.rb-toolbar`, chip lọc phòng `.rb-chip`, và khung `.rb-table-card` / `.rb-table`.
    - Thêm thanh chọn ngày (`Hôm trước`, `<input type="date">`, `Hôm nay`, `Ngày mai`).
    - Render bảng `07:00–21:00` (28 cột 30 phút, cột đầu dính `sticky left: 0` hiển thị tên phòng + sức chứa); các lịch đặt render đúng `colSpan = calcSlotSpan(startTime, endTime)` với style `.rb-slot`, gắn badge `Của tôi` nếu `isOwner`; ô trống chưa quá giờ bấm được để mở `BookingModal` điền sẵn phòng/ngày/giờ (nếu chưa login → mở `AuthModal`, đăng nhập xong mở tiếp `BookingModal`).
    - Nút `Đặt phòng ngay` ở Header và Hero điều hướng sang `Lịch phòng` (hoặc mở thẳng `BookingModal`).
  - [ ] **Step 4: Chạy lint, build & kiểm tra thủ công UI luồng đặt/trùng/hủy/reload**
    - Run: `npm run lint && npm run build && npx vitest run`
    - Mở app local (`dev:api` + `dev`): tạo lịch hợp lệ → thấy ngay trên bảng → bấm F5 vẫn còn → thử đặt trùng `09:30–10:30` thấy banner lỗi `409` → thử đặt liền kề `10:00–11:00` thành công → hủy lịch biến mất khỏi bảng.
    - Commit: `git add src && git commit -m "feat: replace static schedule with real 30-min grid, booking modal, and cancel/revoke modal"`
- **Bằng chứng:** `npm run lint`, `npm run build`, `vitest run` xanh; `grep` xác nhận không còn mảng `bookings` tĩnh trong `src/data.ts`; Network tab chứng minh `GET/POST /api/bookings` và dữ liệu giữ nguyên sau reload.
- **Điều kiện chuyển nghiệm thu:** Toàn bộ luồng xem lịch, lọc phòng/ngày, đặt phòng, báo lỗi trùng, hủy và thu hồi trên lưới lịch chạy bằng dữ liệu Supabase thật và giữ đúng thẩm mỹ `.rb-table-card`.

---

### Task 8: Giao Diện `Lịch Của Tôi`, Màn Hình `Quản Trị Thu Hồi` & Kiểm Tra Responsive `375px`

- **Mục tiêu:** Xây dựng hoàn chỉnh 2 view nghiệp vụ còn lại (`Lịch của tôi` và `Quản trị`) theo đúng phong cách `.rb-card-white` / `.rb-table-card` hiện có, hiển thị rõ lịch bị thu hồi kèm lý do, và kiểm tra kỹ responsive mobile `375px` + điều hướng bàn phím (`Escape`, focus).
- **AC ID:** **AC-12, AC-14, AC-16, AC-17** (hiển thị lịch sử hủy/thu hồi cho chủ lịch và giao diện thao tác thu hồi cho admin).
- **Input / Output:**
  - *Input:* `GET /api/bookings/me?scope=upcoming|history`, `GET /api/admin/bookings?date=&roomId=&status=`, `POST /cancel`, `POST /revoke`.
  - *Output:* Trang `Lịch của tôi` chia 2 tab (`Sắp tới` có nút `Hủy lịch`; `Lịch sử` hiển thị badge `Đã hủy` / `Bị thu hồi` + hộp ghi rõ `Lý do thu hồi`, người thu hồi, thời điểm); trang `Quản trị` cho `admin` lọc toàn bộ lịch và thu hồi trực tiếp kèm ô nhập lý do bắt buộc.
- **File dự kiến:**
  - Create: `src/components/MyBookingsView.tsx`, `src/components/AdminBookingsView.tsx`
  - Modify: `src/App.tsx`, `src/App.css`
- **Phụ thuộc:** Task 5, Task 6, Task 7.
- **Interfaces:**
  - Consumes: `api.bookings.{mine,cancel,revoke}`, `api.admin.listBookings`, `BookingDetailModal`.
  - Produces:
    - `<MyBookingsView currentUser onRequireAuth onOpenSchedule />`
    - `<AdminBookingsView rooms currentUser />`
- **Cách kiểm tra & Bước thực hiện:**
  - [ ] **Step 1: Cài đặt `MyBookingsView.tsx`**
    - Nếu chưa đăng nhập: hiển thị thẻ nhắc đăng nhập với nút `Đăng nhập ngay`.
    - Nếu đã đăng nhập: 2 nút `.rb-chip` `Sắp tới` và `Lịch sử`. Tab `Sắp tới` gọi `api.bookings.mine('upcoming')`, hiện nút `Hủy lịch` cho lịch chưa đến giờ bắt đầu. Tab `Lịch sử` gọi `api.bookings.mine('history')`, hiển thị rõ trạng thái `Đã kết thúc` / `Đã hủy` / `Bị thu hồi`; riêng lịch `revoked` có hộp cảnh báo nổi bật ghi rõ `Lý do thu hồi: ...`, người thu hồi và thời điểm, kèm nút nhanh `Đặt lịch mới`.
  - [ ] **Step 2: Cài đặt `AdminBookingsView.tsx` và tích hợp vào `src/App.tsx`**
    - Chỉ mount khi `currentUser?.role === 'admin'` (nếu không phải admin mà truy cập view, hiển thị thông báo không có quyền).
    - Bộ lọc: chọn ngày (hoặc xem tất cả ngày gần đây), lọc phòng, lọc trạng thái (`Tất cả`, `Đang hoạt động`, `Đã hủy`, `Đã thu hồi`).
    - Bảng danh sách hiển thị phòng, ngày/giờ, tiêu đề, chủ lịch (`ownerName` + `ownerEmail`), trạng thái, lý do thu hồi (nếu có), và nút `Thu hồi` cho lịch `active` chưa kết thúc (mở modal xác nhận có input `reason` bắt buộc `5–300` ký tự, báo lỗi server nếu không hợp lệ).
  - [ ] **Step 3: Kiểm tra Accessibility & Responsive `375px` trên `src/App.css`**
    - Đảm bảo mọi modal bắt sự kiện `Escape` để đóng, tất cả nút icon có `aria-label`, ở viewport `375px` header, toolbar lọc, modal và card `Lịch của tôi` / `Quản trị` không vỡ bố cục hoặc tràn ngang ngoài container cuộn bảng.
  - [ ] **Step 4: Chạy lint, build, test & rà soát end-to-end local**
    - Run: `npm run lint && npm run build && npx vitest run`
    - Kiểm tra thủ công 2 phiên song song (`sv1` và `admin` trên 2 cửa sổ trình duyệt): `admin` thu hồi lịch của `sv1` với lý do cụ thể → `sv1` reload `Lịch của tôi → Lịch sử` thấy đúng trạng thái `Bị thu hồi` và lý do → khung giờ đặt lại được ngay.
    - Commit: `git add src && git commit -m "feat: add My Bookings view, Admin Revoke view, and 375px responsive polish"`
- **Bằng chứng:** `npm run lint`, `npm run build`, `vitest run` xanh; ảnh chụp UI desktop + `375px` của `Lịch phòng`, `Lịch của tôi` (hiện lý do thu hồi), và `Quản trị`.
- **Điều kiện chuyển nghiệm thu:** Toàn bộ 9 module hoạt động end-to-end cục bộ với Supabase/Postgres thật, không lỗi console, không vỡ layout ở `375px`.

---

### Task 9: Deploy Supabase Cloud + Vercel Production & Nghiệm Thu Tổng Thể (AC-01 → AC-18)

- **Mục tiêu:** Khởi tạo/chạy migration & seed trên Supabase Cloud production, deploy ứng dụng lên Vercel (Frontend + `/api/*`), chạy smoke test toàn diện trực tiếp trên URL production với 3 tài khoản (`sv1`, `sv2`, `admin`), và lập báo cáo bằng chứng nghiệm thu đối chiếu `docs/05-verification-checklist.md`.
- **AC ID:** **AC-18** và xác nhận cuối cùng toàn bộ **AC-01 → AC-18**.
- **Input / Output:**
  - *Input:* Tài khoản Supabase Cloud (`DATABASE_URL` production), tài khoản Vercel CLI/MCP, mã nguồn đã hoàn thiện ở Task 1–8.
  - *Output:* URL production hoạt động trên Vercel kết nối Supabase Cloud thật; file báo cáo bằng chứng `docs/evidence/mvp-v1-verification.md` khớp mẫu Evidence Index trong `docs/05-verification-checklist.md`.
- **File dự kiến:**
  - Create: `docs/evidence/mvp-v1-verification.md`
  - Modify: `README.md` (cập nhật hướng dẫn biến môi trường, chạy local, test và URL deploy)
- **Phụ thuộc:** Task 1–8 hoàn tất; **cần quyền truy cập dịch vụ ngoài (Supabase Cloud + Vercel)** từ người dùng.
- **Interfaces:**
  - Consumes: `npm run db:migrate`, `npm run db:seed`, `npm run test`, `npm run build`, `vercel` CLI / Vercel MCP.
  - Produces: Bản deploy live trên Vercel + tài liệu bằng chứng nghiệm thu `docs/evidence/mvp-v1-verification.md`.
- **Cách kiểm tra & Bước thực hiện:**
  - [ ] **Step 1: Khởi tạo & migrate Supabase Cloud Production**
    - Cấu hình `.env` (không commit `.env`) với `DATABASE_URL` Supabase Cloud production và mật khẩu seed đã chốt.
    - Run: `npm run db:migrate && npm run db:seed`
    - Expected: Tạo thành công 4 bảng, bật RLS, tồn tại ràng buộc `excl_active_room_overlap`, có đủ 3 phòng (`Phòng A/B/C`) và 3 tài khoản (`sv1`, `sv2`, `admin`) kiểm tra được trong Supabase Table Editor.
  - [ ] **Step 2: Chạy lại toàn bộ bộ test tự động, lint và build**
    - Run: `npx vitest run && npm run lint && npm run build`
    - Expected: 100% test PASS (AC-01 → AC-17), lint 0 lỗi, build `dist/` thành công.
  - [ ] **Step 3: Cấu hình biến môi trường & Deploy lên Vercel Production**
    - Thiết lập trên Vercel (CLI hoặc MCP): `DATABASE_URL`, `AUTH_SECRET`, `APP_TIMEZONE=Asia/Ho_Chi_Minh`, `NODE_ENV=production`.
    - Run: `vercel --prod` (hoặc deploy qua Vercel MCP) và ghi nhận URL live.
    - Expected: Build trên Vercel xanh, `GET <PROD_URL>/api/rooms` trả `200` với 3 phòng thật từ Supabase.
  - [ ] **Step 4: Chạy Smoke Test trực tiếp trên Production (AC-18) & kiểm tra Supabase Table Editor**
    - Thực hiện và ghi log/ảnh bằng chứng trên `<PROD_URL>`:
      1. `sv1` đăng nhập → tạo lịch Phòng A `09:00–10:00` → F5 reload vẫn còn (Network thấy `GET /api/bookings` `200`).
      2. `sv2` đăng nhập → thử đặt trùng `09:30–10:30` bị `409`; thử gọi hủy lịch của `sv1` bị `403`; đặt liền kề `10:00–11:00` thành công `201`.
      3. `admin` đăng nhập → vào tab `Quản trị` → thu hồi lịch của `sv1` kèm lý do → `sv1` reload `Lịch của tôi → Lịch sử` thấy trạng thái `Bị thu hồi` và đúng lý do → khung `09:00–10:00` đặt lại được ngay.
      4. `sv1` đăng xuất → kiểm tra cookie cũ gọi `/api/auth/me` trả `401`.
      5. Đối chiếu bảng `bookings` và `sessions` trực tiếp trong Supabase Table Editor (không lộ bí mật).
  - [ ] **Step 5: Ghi báo cáo bằng chứng `docs/evidence/mvp-v1-verification.md` & commit**
    - Điền đủ bảng Evidence Index (ID, AC, lệnh/thao tác, mong đợi, kết quả quan sát, file/ảnh/log bằng chứng, trạng thái `Đạt`), cập nhật `README.md`.
    - Commit: `git add docs/evidence/mvp-v1-verification.md README.md && git commit -m "docs: record MVP v1 verification evidence and production deploy guide"`
- **Bằng chứng:** URL production live, bảng Evidence Index đầy đủ AC-01 → AC-18 (không có mục nào đánh dấu đạt khi chưa chạy), kết quả `vitest run` + `lint` + `build`, ảnh/log Network và Supabase Table Editor đã che bí mật.
- **Điều kiện chuyển nghiệm thu:** Toàn bộ 18 AC (`AC-01 → AC-18`) đạt có bằng chứng kiểm chứng được; không còn lỗi nghiêm trọng mở; sẵn sàng bàn giao/báo cáo bài.

---

## Self-Review Checklist (Đã tự rà soát)

- **Phủ spec 100%:** Toàn bộ 9 module và AC-01 → AC-18 trong `docs/superpowers/specs/2026-12-02-roombook-mvp-design.md` đều được ánh xạ tới ít nhất một task cụ thể.
- **Nhất quán interface:** Tên hàm/type (`createPool`, `withTransaction`, `hashPassword`, `requireAuth`, `requireAdmin`, `parseVnDateBounds`, `parseVnSlotToUtc`, `isValidUuid`, `validateRevokeReason`, `api.bookings.*`) khớp giữa `Produces` của task trước và `Consumes` của task sau.
- **Review Focus được khóa bằng test:** Cả 5 trường hợp biên (email hoa/thường, UUID sai định dạng, race `cancel` vs `revoke`, ngày không tồn tại & biên ngày VN, cookie hết hạn/giả mạo + client giả `userId`/`role`) đều có bước test cụ thể trong Task 2, 3, 4, 5.
- **Không persistence giả:** Đã có bước xóa mảng `bookings` mẫu trong `src/data.ts` (Task 7) và kiểm chứng bằng reload + Supabase Table Editor.

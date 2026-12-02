# RoomBook MVP — Tài liệu Thiết kế (Design Doc)

- **Ngày:** 2026-12-02
- **Trạng thái:** Bản nháp chờ khách hàng duyệt (chưa viết code, chưa tạo công việc trên GitHub)
- **Quy mô:** Dự án (MVP đầy đủ 9 module chạy thật và deploy)
- **Tham chiếu hiện trạng:** `src/App.tsx`, `src/data.ts`, `src/App.css`, `docs/01-project-brief.md`, `docs/04-spec-template.md`, `docs/05-verification-checklist.md`

---

## 1. Bối cảnh & Mục tiêu (Intent & Why)

RoomBook hiện là bản React + TypeScript + Vite starter chỉ có giao diện giới thiệu và lịch mẫu tĩnh (`src/data.ts`, ngày cố định `02/12/2026`, khung `08:00–12:00`), chưa có đăng nhập, API, database hay nghiệp vụ thật.

Mục tiêu của đợt này là nâng cấp RoomBook thành một **bản MVP chạy thật, kiểm chứng được và deploy công khai**, giữ nguyên ngôn ngữ thiết kế UI hiện tại, đáp ứng trọn vẹn 9 module:
1. **Xác thực (Auth)** và thu hồi phiên đăng nhập.
2. **Xem lịch phòng** theo ngày và theo phòng từ dữ liệu thật.
3. **Đặt phòng** theo khung giờ hợp lệ, lưu bền vững trên database.
4. **Chống trùng lịch** cả ở tầng ứng dụng lẫn tầng database (an toàn với 2 request đồng thời).
5. **Lịch của tôi** xem lịch sắp tới và lịch sử (đã hủy / bị thu hồi).
6. **Quyền sở hữu & Hủy lịch** (chỉ chính chủ được hủy lịch của mình).
7. **Thu hồi (Revoke)** (quản trị viên thu hồi lịch kèm lý do bắt buộc; thu hồi phiên khi đăng xuất).
8. **Nghiệm thu (Acceptance & Verification)** bằng test tự động và checklist bằng chứng thực tế.
9. **Deploy** hoàn chỉnh lên **Vercel + Supabase**.

---

## 2. Mục tiêu, Ngoài phạm vi & Anti-goals

### Mục tiêu (Goals)
- Giữ nguyên 100% nhận diện và phong cách giao diện hiện tại (`src/App.css`, typography, bảng màu, hero, card, bảng lịch, GSAP animations, responsive 375px).
- Mọi thao tác đọc/ghi lịch và kiểm tra quyền đều đi qua server API và lưu trên PostgreSQL (Supabase); tải lại trang luôn phản ánh đúng dữ liệu DB.
- Không thể phát sinh 2 lịch `active` chồng giờ cùng phòng ngay cả khi 2 yêu cầu gửi tới server tại cùng một thời điểm.
- Mọi yêu cầu bị từ chối (`400`, `401`, `403`, `409`) đều **không làm thay đổi dữ liệu** trong DB và trả về thông báo rõ ràng trên UI.
- Deploy thành công lên URL live của Vercel kết nối Supabase thật và chạy nghiệm thu trực tiếp trên production.

### Ngoài phạm vi MVP (Non-goals)
- Thêm/sửa/xóa danh sách phòng học (CRUD phòng) — MVP dùng cố định 3 phòng seed trong DB.
- Lịch lặp định kỳ (hàng tuần/hàng tháng).
- Gửi thông báo qua Email/SMS/Push.
- Check-in QR tại phòng và tự động thu hồi khi vắng mặt.
- Thanh toán, phê duyệt đặt phòng nhiều cấp, đăng nhập OAuth bên thứ ba (Google/Microsoft).

### Anti-goals (Coi như thất bại dù ứng dụng vẫn chạy)
- Tin `userId` hoặc `role` do client tự gửi lên để xác định quyền sở hữu hoặc quyền quản trị.
- Dùng `localStorage` hoặc mảng hằng số làm persistence giả.
- Chỉ kiểm tra trùng bằng `SELECT` rồi `INSERT` mà không có ràng buộc mức database (gây lọt lịch trùng khi gửi song song).
- Làm vỡ bố cục/thiết kế UI hiện có hoặc thay thế bằng giao diện mặc định khác phong cách.
- Báo hoàn thành chỉ vì `npm run build` thành công mà chưa chạy kiểm chứng toàn bộ tiêu chí nghiệm thu.

---

## 3. So sánh Phương án & Quyết định Kiến trúc (Approaches & ADR)

### Các phương án đã cân nhắc
| Phương án | Mô tả | Ưu điểm | Đánh đổi |
|---|---|---|---|
| **A. Vite + Vercel API (`/api/*`) + Neon Postgres** | Giữ nguyên repo Vite, thêm Vercel Serverless Functions xử lý REST API và kết nối Neon Postgres | 1 repo, deploy 1 nơi, API REST tường minh, Postgres `EXCLUDE` chống trùng tuyệt đối | Cần cấu hình Postgres bên ngoài (Neon) |
| **B. Vite + Supabase Auth + Postgres RLS/RPC** | Frontend gọi thẳng Supabase SDK; logic nghiệp vụ đặt trong Postgres RLS và SQL RPC | Auth dựng rất nhanh, không cần viết lớp API riêng | Logic nằm sâu trong SQL/RLS, khó viết test REST API cục bộ và khó đối chiếu hợp đồng API tường minh |
| **C. Vite + Express/Fastify riêng + Render/Railway** | Tách backend Express/Fastify và deploy riêng | Chạy local dễ với SQLite, test REST thuận tiện | Quản lý 2 nơi; free tier hay bị ngủ (cold start), SQLite không bền vững trên container ephemeral |

### Phương án được khách hàng chọn: **Vercel + Supabase (Kiến trúc kết hợp A + B)**
- **Frontend & API trên Vercel:** Giữ nguyên toàn bộ project React + Vite hiện tại, bổ sung thư mục `/api/*` chạy dưới dạng Vercel Functions (Node.js/TypeScript) trong cùng 1 repository.
- **Database trên Supabase PostgreSQL:** Dùng Supabase làm PostgreSQL managed database (kết nối từ server `/api/*` qua `DATABASE_URL`). Bật RLS chặn truy cập trực tiếp từ `anon` key ở trình duyệt để mọi yêu cầu bắt buộc đi qua lớp xác thực và quy tắc nghiệp vụ trên `/api/*`.
- **Lý do chọn hướng kết hợp này:**
  1. Đáp ứng đúng yêu cầu deploy trên **Vercel + Supabase** của khách hàng.
  2. Giữ nguyên 100% UI và mã nguồn Vite hiện có, chỉ deploy 1 project trên Vercel.
  3. Tận dụng **PostgreSQL `EXCLUDE USING gist`** trên Supabase để chống trùng đồng thời ở cấp database engine, đồng thời tận dụng **Supabase Table Editor** làm công cụ soi DB trước/sau cực tiện khi nghiệm thu.
  4. Giữ các endpoint REST tường minh (`/api/auth/*`, `/api/rooms`, `/api/bookings/*`, `/api/admin/*`) để kiểm soát chính xác mã lỗi (`400/401/403/409`), thu hồi phiên ngay lập tức trên server, và viết bộ test tự động API sạch sẽ.

---

## 4. Quy tắc Nghiệp vụ & Ràng buộc đã chốt

### 4.1. Vai trò & Tài khoản
- **2 vai trò:** `student` và `admin`.
- **Đăng ký tự do** luôn gán vai trò `student` (không cho client tự truyền `role: "admin"`).
- **Seed mặc định trong DB** (phục vụ demo và nghiệm thu):
  - `sv1@roombook.edu.vn` (`student`)
  - `sv2@roombook.edu.vn` (`student`)
  - `admin@roombook.edu.vn` (`admin`)
  - *(Đề xuất kỹ thuật của agent: mật khẩu tài khoản seed được thiết lập qua biến môi trường hoặc script seed riêng, ghi rõ trong tài liệu nghiệm thu, không hardcode bí mật production trong mã frontend.)*

### 4.2. Quy tắc Xác thực & Thu hồi phiên (Auth)
- Đăng nhập bằng `email` + `password`. Mật khẩu lưu dạng hash (`crypto.scrypt` kèm salt ngẫu nhiên, so sánh hằng thời gian `timingSafeEqual`).
- Khi đăng nhập thành công, server tạo bản ghi trong bảng `sessions` (lưu `token_hash` SHA-256 của token ngẫu nhiên 32-byte, hạn mặc định **7 ngày** — *quyết định kỹ thuật của agent*) và trả token qua cookie `rb_session` (`HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` ở production).
- Mỗi request cần xác thực đều kiểm tra bảng `sessions`: phải tồn tại, `revoked_at IS NULL`, và `expires_at > NOW()`.
- **Thu hồi phiên khi đăng xuất (`POST /api/auth/logout`):** Cập nhật `sessions.revoked_at = NOW()` trên DB và xóa cookie. Nếu ai đó giữ lại cookie cũ và gửi request tiếp → server trả `401 Unauthorized`.

### 4.3. Quy tắc Thời gian & Đặt phòng
- **Múi giờ chuẩn:** `Asia/Ho_Chi_Minh` (`UTC+7`).
  - Quy ước truyền API: ISO-8601 có offset `+07:00` (hoặc UTC `Z`), server chuẩn hóa sang `Asia/Ho_Chi_Minh` để kiểm tra khung giờ và lưu xuống DB dạng `TIMESTAMPTZ`.
- **Giờ hoạt động:** `07:00` đến `21:00` trong cùng một ngày theo `Asia/Ho_Chi_Minh` (không đặt vắt qua nửa đêm).
- **Bước thời gian:** Bội số của **30 phút** (`:00` hoặc `:30`, giây và mili-giây bằng `0`).
- **Thời lượng hợp lệ:** Tối thiểu **30 phút**, tối đa **180 phút (3 giờ)**; bắt buộc `start_time < end_time`.
- **Ràng buộc quá khứ & tương lai:**
  - Chặn đặt khi `start_time <= NOW()` (theo thời gian server).
  - Chỉ cho đặt trước tối đa **14 ngày** kể từ ngày hiện tại theo `Asia/Ho_Chi_Minh`.
- **Quy tắc khoảng & chống trùng:**
  - Khoảng nửa mở `[start_time, end_time)`.
  - Hai lịch **cùng phòng** được coi là trùng nếu `a.start_time < b.end_time AND b.start_time < a.end_time` và cả hai có `status = 'active'`.
  - Hai lịch **liền kề** (ví dụ `09:00–10:00` và `10:00–11:00`) được phép.
  - Hai lịch **khác phòng cùng giờ** được phép.
- **Giới hạn chống ôm phòng:** Mỗi tài khoản `student` có tối đa **3 lịch `active` sắp tới** (điều kiện `status = 'active' AND end_time > NOW()`). *(Quyết định kỹ thuật của agent: chỉ áp dụng giới hạn 3 lịch với `student`, không giới hạn `admin` nếu admin đặt phòng cho sự kiện chung; và cho phép 1 người đặt khác phòng nếu chưa vượt quá 3 lịch active — trừ khi khách hàng muốn cấm tự trùng giờ cá nhân.)*
- **Dữ liệu mục đích đặt phòng:** `title` bắt buộc (3–100 ký tự sau khi trim), `purpose` tùy chọn (tối đa 300 ký tự) — *quyết định kỹ thuật của agent*.

### 4.4. Quy tắc Trạng thái, Hủy lịch & Thu hồi lịch
- **Trạng thái lịch:** `active` | `cancelled` | `revoked` (không xóa cứng bản ghi).
- **Chỉ lịch `active` chiếm phòng:** Ngay khi chuyển sang `cancelled` hoặc `revoked`, khung giờ đó được giải phóng và có thể đặt lại ngay lập tức (bởi bất kỳ ai, kể cả chủ cũ).
- **Hủy lịch (`student` hoặc chính chủ):**
  - Chỉ chủ sở hữu (`booking.user_id === currentUser.id`) mới được hủy.
  - Nếu người khác gọi hủy → `403 Forbidden`, DB không đổi.
  - Chỉ hủy được khi `status === 'active'` và `NOW() < start_time`. Nếu lịch đã hủy/thu hồi hoặc đã tới giờ bắt đầu → `409 Conflict` kèm lý do rõ ràng.
  - Khi thành công: `status = 'cancelled'`, `cancelled_at = NOW()`.
- **Thu hồi lịch (`admin`):**
  - Chỉ vai trò `admin` mới được gọi thu hồi; `student` gọi → `403 Forbidden`, DB không đổi.
  - Bắt buộc truyền `reason` (`5–300` ký tự sau khi trim); thiếu hoặc quá ngắn/dài → `400 Bad Request`, DB không đổi.
  - Chỉ thu hồi được khi `status === 'active'` và `NOW() < end_time` (cho phép admin thu hồi cả lịch sắp tới lẫn lịch đang diễn ra trong tình huống khẩn cấp). Nếu đã hủy/thu hồi hoặc đã kết thúc → `409 Conflict`.
  - Khi thành công: `status = 'revoked'`, `revoked_by = currentAdmin.id`, `revoked_at = NOW()`, `revoke_reason = reason`.

---

## 5. Thiết kế Dữ liệu (Supabase PostgreSQL)

Bật extension `btree_gist` để tạo Exclusion Constraint chống trùng khung giờ trên cùng phòng.

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email         TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('student', 'admin')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE sessions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL UNIQUE,
  expires_at  TIMESTAMPTZ NOT NULL,
  revoked_at  TIMESTAMPTZ NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE rooms (
  id          TEXT PRIMARY KEY,          -- 'a', 'b', 'c'
  name        TEXT NOT NULL,             -- 'Phòng A', 'Phòng B', 'Phòng C'
  capacity    INTEGER NOT NULL CHECK (capacity > 0),
  location    TEXT NOT NULL,             -- 'Tầng 2', 'Tầng 3'
  color_token TEXT NOT NULL DEFAULT 'mint',
  is_active   BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE bookings (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id       TEXT NOT NULL REFERENCES rooms(id),
  user_id       UUID NOT NULL REFERENCES users(id),
  title         TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 3 AND 100),
  purpose       TEXT NOT NULL DEFAULT '' CHECK (char_length(purpose) <= 300),
  start_time    TIMESTAMPTZ NOT NULL,
  end_time      TIMESTAMPTZ NOT NULL,
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled', 'revoked')),
  cancelled_at  TIMESTAMPTZ NULL,
  revoked_by    UUID NULL REFERENCES users(id),
  revoked_at    TIMESTAMPTZ NULL,
  revoke_reason TEXT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT chk_booking_time_order CHECK (end_time > start_time),
  CONSTRAINT chk_booking_revoke_fields CHECK (
    status <> 'revoked'
    OR (
      revoked_by IS NOT NULL
      AND revoked_at IS NOT NULL
      AND revoke_reason IS NOT NULL
      AND char_length(trim(revoke_reason)) BETWEEN 5 AND 300
    )
  ),
  CONSTRAINT excl_active_room_overlap
    EXCLUDE USING gist (
      room_id WITH =,
      tstzrange(start_time, end_time, '[)') WITH &&
    )
    WHERE (status = 'active')
);

CREATE INDEX idx_bookings_room_time ON bookings (room_id, start_time) WHERE status = 'active';
CREATE INDEX idx_bookings_user_status ON bookings (user_id, status, start_time DESC);
CREATE INDEX idx_sessions_user ON sessions (user_id) WHERE revoked_at IS NULL;
```

### Đảm bảo đồng thời (Concurrency Safety)
1. **Hai người đặt cùng phòng, cùng khung giờ cùng lúc:** Ràng buộc `excl_active_room_overlap` trong PostgreSQL đảm bảo ở mức nguyên tử chỉ 1 lệnh `INSERT` thành công; lệnh còn lại nhận mã lỗi Postgres `23P01` và API ánh xạ sang `409 Conflict` (`BOOKING_CONFLICT`).
2. **Cùng một sinh viên gửi 2 request song song để vượt trần 3 lịch `active`:** Transaction tạo lịch gọi `SELECT pg_advisory_xact_lock(hashtext($user_id::text))` trước khi đếm số lịch `active` và `INSERT`.
3. **Bảo mật Supabase:** Bật `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` trên cả 4 bảng mà không tạo policy cho `anon`/`authenticated` của PostgREST, đảm bảo không thể đọc/ghi trực tiếp từ client bằng anon key; chỉ backend `/api/*` dùng kết nối server `DATABASE_URL` thao tác dữ liệu.

---

## 6. Hợp đồng API REST (`/api/*`)

Tất cả response lỗi dùng chung một định dạng JSON:
```json
{
  "error": {
    "code": "BOOKING_CONFLICT",
    "message": "Khung giờ 09:30–10:30 tại Phòng A đã có lịch khác."
  }
}
```

| Endpoint | Quyền | Input chính | Thành công | Lỗi chính | Tác động dữ liệu |
|---|---|---|---|---|---|
| `POST /api/auth/register` | Công khai | `{ email, name, password }` (pass ≥ 8 ký tự) | `201` + `{ user }` + Set-Cookie | `400` (dữ liệu sai), `409` (email đã tồn tại) | Thêm `users` (role=`student`) + `sessions` |
| `POST /api/auth/login` | Công khai | `{ email, password }` | `200` + `{ user }` + Set-Cookie | `400`, `401` (sai email/mật khẩu) | Thêm `sessions` |
| `POST /api/auth/logout` | Đã đăng nhập | Cookie `rb_session` | `200` + Clear-Cookie | `401` (chưa đăng nhập / phiên đã thu hồi) | Đặt `sessions.revoked_at = NOW()` |
| `GET /api/auth/me` | Đã đăng nhập | Cookie `rb_session` | `200` + `{ user: { id, email, name, role } }` | `401` | Chỉ đọc |
| `GET /api/rooms` | Công khai | — | `200` + `{ rooms }` | `500` | Chỉ đọc (`rooms` active) |
| `GET /api/bookings` | Công khai (biết `isOwner` nếu đã login) | `?date=YYYY-MM-DD&roomId=all\|a\|b\|c` | `200` + `{ date, timezone, bookings }` | `400` (ngày hoặc phòng không hợp lệ) | Chỉ đọc lịch `active` của ngày đó; ẩn `email` người đặt nếu không phải admin/chủ lịch |
| `GET /api/bookings/me` | Đã đăng nhập | `?scope=upcoming\|history` | `200` + `{ bookings }` (gồm cả `revokeReason`, `revokedAt`, `revokedByName`) | `401`, `400` | Chỉ đọc lịch của `currentUser.id` |
| `GET /api/admin/bookings` | Chỉ `admin` | `?date=YYYY-MM-DD&roomId=...&status=all\|active\|cancelled\|revoked` | `200` + `{ bookings }` (kèm `ownerName`, `ownerEmail`) | `401`, `403`, `400` | Chỉ đọc |
| `POST /api/bookings` | Đã đăng nhập | `{ roomId, date, startTime, endTime, title, purpose? }` (giờ `HH:mm` theo VN hoặc ISO) | `201` + `{ booking }` | `400` (sai định dạng/giờ/quá khứ/quá 14 ngày/ngoài 07:00–21:00/không chia hết 30p/thời lượng ngoài 30–180p), `401`, `404` (phòng không tồn tại), `409` (trùng lịch hoặc vượt quá 3 lịch active sắp tới) | Thêm 1 dòng `bookings` với `status='active'`, `user_id=currentUser.id` |
| `POST /api/bookings/:id/cancel` | Chủ lịch | Path `:id` | `200` + `{ booking }` | `401`, `403` (không phải chủ lịch), `404`, `409` (không còn `active` hoặc đã tới giờ bắt đầu) | Cập nhật `status='cancelled'`, `cancelled_at=NOW()` |
| `POST /api/bookings/:id/revoke` | Chỉ `admin` | Path `:id`, Body `{ reason }` (5–300 ký tự) | `200` + `{ booking }` | `400` (thiếu/sai độ dài `reason`), `401`, `403` (không phải admin), `404`, `409` (không còn `active` hoặc đã kết thúc) | Cập nhật `status='revoked'`, `revoked_by`, `revoked_at`, `revoke_reason` |

*Quyết định kỹ thuật của agent:* Với `POST /api/bookings`, nhận `{ roomId, date: "YYYY-MM-DD", startTime: "HH:mm", endTime: "HH:mm", title, purpose }` và server tự ghép offset `+07:00` (`Asia/Ho_Chi_Minh`) giúp UI đơn giản, tránh hoàn toàn lỗi lệch múi giờ trình duyệt giữa các máy.

---

## 7. Thiết kế Giao diện (Giữ nguyên UI hiện tại)

Tái sử dụng toàn bộ hệ CSS và layout trong `src/App.css` và `src/App.tsx` (không đổi bảng màu navy/slate/surface, font, hero, room cards, bento, 3 bước):

1. **Thanh Header (`.rb-header`):**
   - Nav trái: `Tổng quan` · `Phòng học` · `Lịch phòng` · `Lịch của tôi` · `Quản trị` *(chỉ hiển thị khi `user.role === 'admin'`)*. Link `Lộ trình` giữ lại ở phần `Điều hướng` trong footer.
   - Cụm phải: giữ nguyên ô tìm phòng `.rb-search` + nút `Đặt phòng ngay` `.rb-btn-navy` + thay nút avatar `RB` tĩnh thành nút `Đăng nhập` (khi chưa đăng nhập) hoặc nút avatar viết tắt tên người dùng mở menu nhỏ hiển thị tên, vai trò (`Sinh viên` / `Quản trị`) và nút `Đăng xuất`.
2. **Màn hình `Tổng quan`:**
   - Giữ nguyên cấu trúc 5 section hiện tại; thay số liệu tĩnh ở card phòng nổi bật bằng danh sách phòng đọc từ `GET /api/rooms` và thông tin lịch thực tế hôm nay.
3. **Màn hình `Lịch phòng`:**
   - Giữ nguyên `.rb-toolbar` và `.rb-table-card`.
   - Thêm cụm chọn ngày (`Hôm trước`, input `type="date"`, `Hôm nay`, `Ngày mai`) mặc định là hôm nay theo `Asia/Ho_Chi_Minh`.
   - Bảng lịch hiển thị khung `07:00 – 21:00` theo bước `30 phút` (cuộn ngang mượt trong `.rb-table-card`); mỗi lịch đặt gộp ô (`colSpan`) tương ứng thời lượng thực tế, giữ style `.rb-slot` có màu theo phòng/trạng thái, gắn nhãn `Của tôi` nếu `isOwner === true`.
   - Bấm vào ô trống (chưa quá giờ) → mở **Modal Đặt phòng** điền sẵn phòng, ngày, giờ bắt đầu (mặc định +1 giờ). Nếu chưa đăng nhập → mở **Modal Đăng nhập**, sau khi đăng nhập mở tiếp Modal Đặt phòng.
   - Bấm vào ô lịch đã đặt → mở **Modal Chi tiết lịch**: hiển thị phòng, ngày, giờ, tiêu đề, mục đích; hiện nút `Hủy lịch` nếu là chủ lịch (và chưa đến giờ bắt đầu), hoặc khối `Thu hồi lịch` (ô nhập lý do bắt buộc + nút xác nhận) nếu là `admin`.
4. **Màn hình `Lịch của tôi` (View mới dùng chung design token hiện có):**
   - Chưa đăng nhập → hiển thị thẻ nhắc đăng nhập kèm nút mở Modal Đăng nhập.
   - Đã đăng nhập → 2 tab `.rb-chip`: `Sắp tới` (lịch `active`, có nút `Hủy lịch` kèm xác nhận) và `Lịch sử` (lịch đã qua, `Đã hủy`, `Bị thu hồi` — lịch bị thu hồi có hộp nổi bật ghi rõ **Lý do thu hồi**, người thu hồi và thời điểm).
5. **Màn hình `Quản trị` (chỉ hiển thị cho `admin`):**
   - Bộ lọc ngày, phòng, trạng thái (`Tất cả`, `Đang hoạt động`, `Đã hủy`, `Đã thu hồi`).
   - Bảng/thẻ danh sách lịch kèm tên & email chủ lịch; các lịch `active` chưa kết thúc có nút `Thu hồi` mở modal nhập lý do bắt buộc.
6. **Trạng thái UI & Khả năng truy cập:**
   - Đầy đủ 4 trạng thái `loading` (skeleton/trạng thái đang tải), `empty` (chưa có lịch), `error` (banner `.rb-notice` nêu rõ lỗi từ server), `success` (thông báo rõ hành động vừa thực hiện).
   - Modal đóng được bằng phím `Escape` hoặc bấm nền ngoài; các nút và form dùng semantic HTML (`<button>`, `<label>`, `aria-label`); kiểm tra responsive ở chiều rộng `375px` không tràn ngang ngoài vùng bảng cuộn.

---

## 8. Tiêu chí Nghiệm thu & Kế hoạch Triển khai (Acceptance & Deploy)

### 8.1. Tiêu chí Nghiệm thu (Acceptance Criteria)
Bao phủ toàn bộ 12 kịch bản trong `docs/05-verification-checklist.md` và mở rộng đủ cho Auth, Thu hồi và Deploy:

| AC ID | Kịch bản kiểm chứng | Kết quả quan sát được (Then) | Tác động dữ liệu |
|---|---|---|---|
| AC-01 | Đăng ký tài khoản mới & đăng nhập | Trả `201`/`200`, đặt cookie `HttpOnly`, header hiện tên & vai trò `Sinh viên` | Tạo 1 dòng `users` (role=`student`) + 1 dòng `sessions` |
| AC-02 | Đăng xuất (thu hồi phiên) & dùng lại cookie cũ | Logout trả `200`; gọi `GET /api/auth/me` hoặc `POST /api/bookings` bằng cookie cũ trả `401` | `sessions.revoked_at` được ghi nhận; không tạo lịch |
| AC-03 | Đặt lịch hợp lệ (ví dụ Phòng A, `09:00–10:00`, ngày hợp lệ) | Trả `201`, lịch xuất hiện ngay trên bảng `Lịch phòng` và trong `Lịch của tôi` | Thêm 1 dòng `bookings` (`status='active'`, đúng `user_id`) |
| AC-04 | Tải lại trang (Reload persistence) | Sau F5, `GET /api/bookings` trả về lịch vừa tạo và UI render lại đúng dữ liệu từ server | DB không đổi, không lấy từ mảng hằng số |
| AC-05 | Lọc theo phòng & đổi ngày | Chọn Phòng B hoặc ngày khác chỉ hiển thị lịch khớp bộ lọc, không lẫn phòng/ngày khác | Chỉ đọc |
| AC-06 | Trùng giờ giao một phần (`09:00–10:00` và `09:30–10:30` cùng phòng) | Request thứ 2 trả `409 Conflict`, UI hiện thông báo trùng lịch | DB chỉ còn đúng lịch đầu tiên, không đổi |
| AC-07 | Trùng hoàn toàn hoặc bao chứa (`09:00–11:00` đè `09:30–10:30`) | Trả `409 Conflict` | DB không đổi |
| AC-08 | Hai lịch liền kề (`09:00–10:00` và `10:00–11:00` cùng phòng) | Cả hai trả `201`, hiển thị kề nhau trên bảng lịch | DB có 2 lịch `active` hợp lệ |
| AC-09 | Khác phòng cùng khung giờ (`Phòng A` & `Phòng B` đều `09:00–10:00`) | Cả hai trả `201` | DB có 2 lịch `active` ở 2 phòng khác nhau |
| AC-10 | Dữ liệu không hợp lệ (`start >= end`, bước không phải 30p, ngoài `07:00–21:00`, quá khứ, >3 giờ, thiếu tiêu đề) | Server trả `400 Bad Request`, UI hiển thị lý do cụ thể | DB không đổi |
| AC-11 | Vượt giới hạn 3 lịch `active` sắp tới của sinh viên | Lịch thứ 4 trả `409 Conflict` báo đã đạt giới hạn | DB chỉ giữ 3 lịch `active` |
| AC-12 | Chủ lịch tự hủy lịch `active` của mình trước giờ bắt đầu | Trả `200`, lịch biến mất khỏi bảng `Lịch phòng`, chuyển sang tab `Lịch sử` (`Đã hủy`), reload vẫn giữ nguyên | `status='cancelled'`, `cancelled_at` khác null |
| AC-13 | Người dùng khác (`sv2`) gửi request hủy trực tiếp lịch của `sv1` | Server trả `403 Forbidden` | Lịch của `sv1` vẫn `status='active'`, DB không đổi |
| AC-14 | Đặt lại khung giờ vừa hủy | Sau khi hủy `09:00–10:00`, đặt lại đúng khung giờ đó trả `201` | Bản ghi cũ giữ `cancelled`, thêm bản ghi mới `active` |
| AC-15 | Hai request đồng thời (`Promise.all`) đặt cùng phòng, cùng giờ | Đúng 1 request trả `201` và đúng 1 request trả `409` | DB chỉ có duy nhất 1 bản ghi `active` cho khung giờ đó |
| AC-16 | `admin` thu hồi lịch của `sv1` kèm lý do hợp lệ | Trả `200`, lịch rời bảng `Lịch phòng`, `sv1` thấy trong `Lịch của tôi → Lịch sử` trạng thái `Bị thu hồi` kèm đúng lý do; khung giờ đặt lại được ngay | `status='revoked'`, lưu đủ `revoked_by`, `revoked_at`, `revoke_reason` |
| AC-17 | `student` gọi API thu hồi hoặc `admin` thu hồi thiếu/ngắn lý do (<5 ký tự) | `student` nhận `403 Forbidden`; thiếu lý do nhận `400 Bad Request` | Lịch giữ nguyên `status='active'`, DB không đổi |
| AC-18 | Nghiệm thu bản deploy production (Vercel + Supabase) | Mở URL live, thực hiện smoke test xuyên suốt với `sv1`, `sv2`, `admin`, kiểm tra reload và bản ghi trong Supabase Table Editor | Toàn bộ luồng hoạt động ổn định trên production |

### 8.2. Chiến lược Kiểm thử & Deploy
- **Kiểm thử tự động:** Viết bộ integration test (Vitest) kiểm tra toàn bộ AC-01 → AC-17 trực tiếp với PostgreSQL thật (bao gồm bắn `Promise.all` cho AC-15 và kiểm tra race condition giới hạn 3 lịch), kèm kiểm tra `npm run build` và `npm run lint`.
  - *Quyết định kỹ thuật của agent (cô lập môi trường test):* Bộ test đọc `TEST_DATABASE_URL` (có thể trỏ tới Postgres cục bộ hoặc chính Supabase), tự tạo một schema tạm riêng biệt `test_run_<uuid>` với `search_path` bao gồm `extensions` (nơi Supabase cài `btree_gist`), chạy đúng file migration SQL trong schema đó rồi `DROP SCHEMA ... CASCADE` sau khi kết thúc. Cách này đảm bảo chạy test an toàn trên máy không có Docker và **không bao giờ chạm hay xóa nhầm dữ liệu demo/production ở schema `public`**.
- **Hạ tầng & Quy trình Deploy (đã chốt với khách hàng):**
  - **Phương thức triển khai:** Tạo mới / cấu hình project **Supabase** (nếu chưa có sẵn) và deploy trực tiếp từ workspace lên **Vercel qua Vercel CLI / MCP** (không bắt buộc dựng GitHub auto-deploy ở bước MVP này).
  - **Các bước chuẩn bị khi triển khai:**
    1. Tạo project **Supabase** (hoặc nối vào project sẵn có) → chạy migration SQL tạo 4 bảng, bật RLS chặn `anon`, tạo ràng buộc `excl_active_room_overlap` → chạy script seed 3 phòng + 3 tài khoản mẫu (`sv1`, `sv2`, `admin`).
    2. Cấu hình biến môi trường trên **Vercel**: `DATABASE_URL` (chuỗi kết nối Postgres pooler của Supabase), `AUTH_SECRET`, `APP_TIMEZONE=Asia/Ho_Chi_Minh`, `NODE_ENV=production`.
    3. Deploy trực tiếp lên **Vercel** qua Vercel CLI / MCP (build Vite frontend ra `dist/` và expose `/api/*` serverless functions trên cùng 1 domain).
    4. Chạy smoke test (AC-18) trên URL live với cả 3 tài khoản mẫu và lưu bằng chứng đối chiếu theo `docs/05-verification-checklist.md`.

---

## 9. Phần để lại cho bước Lập kế hoạch & Triển khai (Left to the Builder)

Các chi tiết cài đặt nội bộ dưới đây sẽ được quyết định cụ thể ở bước lập kế hoạch (`writing-plans`), không làm thay đổi hợp đồng hay hành vi đã chốt ở trên:
- Cấu trúc chi tiết các thư mục con trong `api/` (hoặc dùng 1 router nhẹ như Hono/Node handler cho `/api/*` với rewrite trong `vercel.json`) và thư mục `src/components/`.
- Lựa chọn thư viện driver PostgreSQL (`pg` hoặc `postgres.js`) phù hợp môi trường serverless pooler của Supabase.
- Cách chạy kết hợp frontend + API ở môi trường local (`vercel dev` hoặc Vite proxy tới dev API server cục bộ).
- Cách tách các modal UI (`AuthModal`, `BookingModal`, `BookingDetailModal`, `RevokeModal`) và hook gọi API trên frontend.

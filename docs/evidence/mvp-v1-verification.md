# RoomBook MVP v1 — Báo Cáo Bằng Chứng Nghiệm Thu (AC-01 → AC-18)

- **Ngày kiểm chứng:** 2026-12-02
- **Repository:** https://github.com/VectorNguyen/project-demo-lab3 (nhánh `main`, commit triển khai `40a9f87`)
- **Production URL (Vercel):** https://roombook-mvp-phi.vercel.app
- **Database (Supabase Cloud):** Project `roombook-mvp` (`PostgreSQL 17.12`, RLS bật trên 4 bảng, ràng buộc `excl_active_room_overlap`)
- **Đặc tả & Kế hoạch đối chiếu:**
  - Spec: `docs/superpowers/specs/2026-12-02-roombook-mvp-design.md`
  - Plan: `docs/superpowers/plans/2026-12-02-roombook-mvp.md`
  - Checklist: `docs/05-verification-checklist.md`

---

## 1. Lệnh kiểm chứng đã chạy & kết quả quan sát

| Lệnh | Kết quả | Ghi chú |
|---|---|---|
| `npm run lint` (`oxlint`) | **Đạt** (0 errors, 10 React Compiler warnings) | 36 files, 116 rules |
| `npm run build` (`tsc -b && vite build`) | **Đạt** (220ms, exit code 0) | Kiểm tra type cả FE (`tsconfig.app.json`) và BE (`tsconfig.server.json`) |
| `npm test` (`vitest run`) | **Đạt** (7/7 files, **27/27 tests pass**, 55.15s) | Chạy trực tiếp trên Supabase Cloud PostgreSQL 17.12 trong schema tạm `test_run_<uuid>` tự xóa |
| `npm run db:migrate && npm run db:seed` | **Đạt** | Áp dụng `0001_init_roombook.sql` và seed idempotent 3 phòng (`a`, `b`, `c`) + 3 user (`sv1`, `sv2`, `admin`) |
| Live Smoke Test trên `https://roombook-mvp-phi.vercel.app` | **Đạt** (14/14 bước pass) | Kiểm thử trực tiếp với `sv1`, `sv2`, `admin` trên production |

---

## 2. Evidence Index (AC-01 → AC-18)

| ID | AC / Hạng mục | Nguồn kiểm chứng | Input / Thao tác | Kết quả mong đợi | Kết quả quan sát | Trạng thái |
|---|---|---|---|---|---|---|
| EV-01 | **AC-01** Đăng ký & Đăng nhập + chuẩn hóa email + chặn `role` giả | `tests/auth.test.ts` & Live Smoke | Đăng ký `"  NewUser@RoomBook.edu.vn "` kèm `role:"admin"`; đăng nhập `"SV1@ROOMBOOK.EDU.VN"` | `201`/`200`, `role="student"`, cookie `HttpOnly; Secure`, trùng email trả `409` | Pass; production `Set-Cookie` có `httpOnly: true, secure: true` | **Đạt** |
| EV-02 | **AC-02** Thu hồi phiên khi Logout | `tests/auth.test.ts` & Live Smoke | `POST /api/auth/logout` rồi dùng lại cookie cũ gọi `GET /api/auth/me` | Logout `200`, ghi `sessions.revoked_at`, cookie cũ bị `401` | Production: `logoutStatus: 200`, `reuseStatus: 401` | **Đạt** |
| EV-03 | **AC-03** Đặt lịch hợp lệ gắn `user_id` từ phiên server | `tests/booking-create.test.ts` & Live Smoke | `sv1` đặt Phòng A `09:00–10:00` (kèm `userId` giả của `sv2` trong test) | `201`, lưu đúng `user_id = sv1`, `status='active'` | Pass ở Vitest và production (`201`) | **Đạt** |
| EV-04 | **AC-04** Tải lại trang / đọc dữ liệu thật từ API | `tests/schedule.test.ts` & Live Smoke | `GET /api/rooms` & `GET /api/bookings?date=...&roomId=a` sau khi tạo | Trả 3 phòng và lịch vừa tạo từ DB (đã xóa mảng `bookings` mẫu trong `src/data.ts`) | Production: `GET /api/rooms` `200` (`count: 3`), `found: true` | **Đạt** |
| EV-05 | **AC-05** Lọc phòng & ngày chuẩn `Asia/Ho_Chi_Minh` | `tests/schedule.test.ts` | Lọc phòng `a`, ngày biên `07:00+07:00` (`00:00Z`), ngày sai `2026-02-30` | Không lẫn phòng/ngày khác, loại lịch `cancelled`, ngày sai trả `400` | Pass (4/4 tests) | **Đạt** |
| EV-06 | **AC-06** Trùng giờ giao một phần (`09:00–10:00` vs `09:30–10:30`) | `tests/booking-create.test.ts`, `tests/db-schema.test.ts`, Live Smoke | `sv2` đặt đè `09:30–10:30` cùng Phòng A | `409 BOOKING_CONFLICT`, DB không đổi (Postgres `23P01`) | Production: `409 BOOKING_CONFLICT` | **Đạt** |
| EV-07 | **AC-07** Trùng hoàn toàn / bao chứa (`08:30–10:30`) | `tests/booking-create.test.ts` | Đặt bao trùm `09:00–10:00` cùng phòng | `409 BOOKING_CONFLICT`, DB không đổi | Pass | **Đạt** |
| EV-08 | **AC-08** Hai lịch liền kề (`09:00–10:00` và `10:00–11:00`) | `tests/booking-create.test.ts`, `tests/db-schema.test.ts`, Live Smoke | `sv2` đặt `10:00–11:00` ngay sau `sv1` ở Phòng A | `201`, khoảng `[start, end)` cho phép liền kề | Production: `201` | **Đạt** |
| EV-09 | **AC-09** Khác phòng cùng khung giờ | `tests/booking-create.test.ts` | Đặt Phòng B `09:00–10:00` trùng giờ Phòng A | `201` | Pass | **Đạt** |
| EV-10 | **AC-10** Dữ liệu không hợp lệ | `tests/booking-create.test.ts` | Ngược giờ, bước `15p`, ngoài `07:00–21:00`, >3h, quá khứ, >14 ngày, title <3 ký tự, phòng lạ | `400` (`404` phòng lạ), số dòng DB không đổi | Pass (8/8 bad cases + `404`) | **Đạt** |
| EV-11 | **AC-11** Giới hạn 3 lịch `active` sắp tới / sinh viên | `tests/booking-create.test.ts` | Đặt 2 lịch + bắn `Promise.all` 2 lịch ở ngưỡng thứ 3 | Đúng `[201, 409]`, tổng lịch active = `3` nhờ `pg_advisory_xact_lock` | Pass | **Đạt** |
| EV-12 | **AC-12** Chủ lịch tự hủy lịch của mình | `tests/booking-lifecycle.test.ts` | `sv1` gọi `POST /api/bookings/:id/cancel` trước giờ bắt đầu | `200`, `status='cancelled'`, `cancelled_at` có giá trị, không xóa cứng | Pass | **Đạt** |
| EV-13 | **AC-13** Người khác gửi request hủy trực tiếp | `tests/booking-lifecycle.test.ts` & Live Smoke | `sv2` gọi `POST /api/bookings/:id/cancel` lịch của `sv1` | `403 FORBIDDEN`, DB giữ nguyên `status='active'` | Production: `403 FORBIDDEN` | **Đạt** |
| EV-14 | **AC-14** Đặt lại khung giờ đã hủy / đã thu hồi | `tests/booking-lifecycle.test.ts` & Live Smoke | Đặt lại đúng Phòng A `09:00–10:00` sau khi hủy hoặc thu hồi | `201`, bản ghi cũ vẫn giữ lịch sử trong DB | Production: `201` | **Đạt** |
| EV-15 | **AC-15** Hai request đồng thời (`Promise.all`) cùng phòng/giờ | `tests/booking-create.test.ts` & Live Smoke | `sv1` & `sv2` gửi song song đặt Phòng C `14:00–15:00` | Đúng `[201, 409]`, DB chỉ có duy nhất 1 bản ghi `active` | Production: `statuses: [201, 409]` | **Đạt** |
| EV-16 | **AC-16** Admin thu hồi kèm lý do & chủ lịch xem lại lý do | `tests/booking-lifecycle.test.ts` & Live Smoke | `admin` thu hồi với lý do `"Bảo trì máy chiếu phòng A"` | `200`, lưu `revoked_by/at/reason`, `sv1` thấy đúng lý do trong `/me?scope=history` | Production: `200`, `revokeReason: "Bảo trì máy chiếu phòng A"` | **Đạt** |
| EV-17 | **AC-17** Sinh viên gọi thu hồi / Admin thu hồi thiếu lý do | `tests/booking-lifecycle.test.ts` & Live Smoke | `sv1` gọi `/revoke` hoặc `admin` gửi `reason: "abc"` | `403` cho student; `400 INVALID_REVOKE_REASON` cho lý do <5 ký tự, DB không đổi | Production: `400 INVALID_REVOKE_REASON`; Vitest: `403` & `400` | **Đạt** |
| EV-18 | **AC-18** Deploy production & kiểm thử live | Vercel + Supabase Cloud | Deploy `roombook-mvp` (`dpl_DB721edBkKZfQymtQnJi6yVS7yAK`) + smoke test 14 bước | Live URL `200`, toàn bộ API/DB thật hoạt động ổn định | Pass toàn bộ 14/14 bước trên `https://roombook-mvp-phi.vercel.app` | **Đạt** |

---

## 3. Các lỗi đã phát hiện & xử lý trong lượt Review độc lập cuối nhánh

1. **ESM `.ts` imports trong Vercel serverless (`api/`, `server/`)** → Chuyển toàn bộ import tương đối sang `.js` theo chuẩn `moduleResolution: "nodenext"`, bỏ `allowImportingTsExtensions` trong `tsconfig.server.json`.
2. **Supabase SSL (`?sslmode=require`) bị `pg` ghi đè** → Bổ sung `sanitizeConnectionString()` trong `server/db/pool.ts` kèm unit test `tests/pool-crypto.test.ts`.
3. **Bảo vệ kết nối idle & `ROLLBACK` trên serverless** → Thêm `pool.on("error", ...)` và `client.release(releaseErr)` khi rollback lỗi.
4. **Harden `verifyPassword`** → Kiểm tra hex & đủ 64-byte (`KEY_LEN`) trước `timingSafeEqual` (đã viết test RED→GREEN phát hiện lỗi trả `true` trên chuỗi hash lỗi).
5. **Chống stale-response & xác nhận hủy trên UI** → Thêm `requestIdRef` cho `ScheduleView`, `MyBookingsView`, `AdminBookingsView`, tránh gọi double-fetch khi đổi ngày lúc đặt phòng và bổ sung xác nhận hủy trong `MyBookingsView`.

### Mục Minor ghi nhận (chưa sửa trong MVP để giữ gọn phạm vi)
- Nút dropdown tài khoản trên Header chưa có sự kiện click ngoài vùng để tự đóng (hiện đóng bằng bấm lại avatar hoặc chuyển trang).
- `AuthModal` giữ trạng thái tab `Đăng nhập`/`Đăng ký` giữa các lần đóng mở.
- Response `POST /api/bookings/:id/revoke` dùng chung `mapMyBooking` (trả `isOwner: true` ở response hành động thu hồi của admin — không ảnh hưởng hiển thị bảng lịch hay phân quyền).

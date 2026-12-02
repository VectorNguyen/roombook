# RoomBook MVP — React/Vite + Vercel API + Supabase PostgreSQL

Nền tảng tra cứu và đặt phòng học nhóm cho sinh viên, giữ nguyên ngôn ngữ thiết kế Google Stitch + GSAP ScrollTrigger và triển khai đầy đủ 9 module chạy thật:
- **Xác thực & Thu hồi phiên:** Đăng ký (`student`), đăng nhập, phiên `HttpOnly` cookie lưu trên server, thu hồi phiên ngay khi đăng xuất.
- **Xem lịch phòng thật:** Khung giờ `07:00–21:00` bước `30 phút` theo `Asia/Ho_Chi_Minh`, bộ chọn ngày và lọc theo phòng.
- **Đặt phòng & Chống trùng đồng thời:** Khoảng nửa mở `[start, end)` (cho phép 2 lịch liền kề), ràng buộc cứng `EXCLUDE USING gist` trên PostgreSQL + `pg_advisory_xact_lock` giới hạn tối đa 3 lịch `active` sắp tới cho sinh viên.
- **Lịch của tôi, Quyền sở hữu & Hủy:** Chỉ chủ lịch được hủy lịch của mình trước giờ bắt đầu (đổi trạng thái mềm, không xóa cứng, mở lại khung giờ ngay).
- **Quản trị & Thu hồi (Revoke):** Quản trị viên xem toàn bộ lịch và thu hồi kèm lý do bắt buộc (`5–300` ký tự); lý do hiển thị trực tiếp trong `Lịch của tôi → Lịch sử`.

## Bản Deploy Production

- **Live URL:** https://roombook-mvp-phi.vercel.app
- **Tài khoản mẫu (seed):**
  - Sinh viên 1: `sv1@roombook.edu.vn` / `RoomBook@2026`
  - Sinh viên 2: `sv2@roombook.edu.vn` / `RoomBook@2026`
  - Quản trị viên: `admin@roombook.edu.vn` / `AdminBook@2026`

## Chạy cục bộ

1. Tạo `.env` từ mẫu [.env.example](.env.example) và điền `DATABASE_URL` / `TEST_DATABASE_URL` (Supabase Cloud Session pooler URI).
2. Cài đặt dependencies, chạy migration và seed:

```powershell
npm install
npm run db:migrate
npm run db:seed
```

3. Chạy song song API server (`http://localhost:3001`) và Vite frontend (`http://localhost:5173`):

```powershell
# Terminal 1
npm run dev:api

# Terminal 2
npm run dev
```

## Kiểm thử & Xác minh

- `npm test`: chạy toàn bộ 27 bài test Vitest trên PostgreSQL thật (cô lập bằng schema tạm `test_run_<uuid>` tự xóa sau khi chạy).
- `npm run lint`: kiểm tra mã nguồn với `oxlint`.
- `npm run build`: kiểm tra TypeScript (`tsc -b`) và đóng gói bản production (`vite build`).

## Tài liệu dự án

1. [Project Brief](docs/01-project-brief.md)
2. [Thiết kế MVP (Spec)](docs/superpowers/specs/2026-12-02-roombook-mvp-design.md)
3. [Kế hoạch triển khai (Plan)](docs/superpowers/plans/2026-12-02-roombook-mvp.md)
4. [Báo cáo bằng chứng nghiệm thu AC-01 → AC-18](docs/evidence/mvp-v1-verification.md)
5. [Checklist Slot 4](docs/05-verification-checklist.md)

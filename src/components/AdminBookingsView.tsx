import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  api,
  ApiError,
  type AdminBookingDto,
  type RoomDto,
  type UserDto,
} from "../lib/api";
import { formatTimestampVn } from "../lib/time";

interface AdminBookingsViewProps {
  rooms: RoomDto[];
  currentUser: UserDto | null;
}

export function AdminBookingsView({
  rooms,
  currentUser,
}: AdminBookingsViewProps) {
  const [date, setDate] = useState("");
  const [roomId, setRoomId] = useState("all");
  const [status, setStatus] = useState("all");
  const [bookings, setBookings] = useState<AdminBookingDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [revokeTarget, setRevokeTarget] = useState<AdminBookingDto | null>(null);
  const [revokeReason, setRevokeReason] = useState("");
  const [revokeError, setRevokeError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const requestIdRef = useRef(0);

  const loadBookings = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    if (currentUser?.role !== "admin") return;
    setLoading(true);
    setError("");
    try {
      const res = await api.admin.listBookings({ date, roomId, status });
      if (reqId !== requestIdRef.current) return;
      setBookings(res.bookings);
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      setError(
        err instanceof ApiError
          ? err.message
          : "Không thể tải danh sách quản trị.",
      );
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [currentUser?.role, date, roomId, status]);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  useEffect(() => {
    if (!revokeTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setRevokeTarget(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [revokeTarget]);

  if (currentUser?.role !== "admin") {
    return (
      <div className="rb-card-white rb-auth-prompt">
        <h2>Không có quyền truy cập</h2>
        <p>Khu vực Quản trị chỉ dành cho tài khoản có vai trò Quản trị viên.</p>
      </div>
    );
  }

  async function handleRevokeSubmit(e: FormEvent) {
    e.preventDefault();
    if (!revokeTarget) return;
    setRevokeError("");
    setSubmitting(true);
    try {
      await api.bookings.revoke(revokeTarget.id, revokeReason);
      setNotice(
        `Đã thu hồi lịch "${revokeTarget.title}" của ${revokeTarget.ownerName}. Khung giờ đã được giải phóng.`,
      );
      setRevokeTarget(null);
      setRevokeReason("");
      await loadBookings();
    } catch (err) {
      setRevokeError(
        err instanceof ApiError
          ? err.message
          : "Không thể thu hồi lịch lúc này.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <div className="rb-subpage-head">
        <div className="rb-eyebrow">
          <span className="rb-eyebrow-line" />
          <span>Quản trị vận hành phòng</span>
        </div>
        <h1>Quản trị &amp; Thu hồi lịch</h1>
        <p>
          Giám sát toàn bộ lịch đặt phòng theo thời gian thực và thực hiện thu
          hồi kèm lý do bắt buộc khi có sự cố hoặc ưu tiên khẩn cấp.
        </p>
      </div>

      <div className="rb-toolbar">
        <div className="rb-filter-group">
          <select
            className="rb-select-chip"
            aria-label="Lọc theo phòng"
            value={roomId}
            onChange={(e) => setRoomId(e.target.value)}
          >
            <option value="all">Tất cả phòng</option>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>

          <select
            className="rb-select-chip"
            aria-label="Lọc theo trạng thái"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="active">Đang hoạt động</option>
            <option value="cancelled">Đã hủy</option>
            <option value="revoked">Đã thu hồi</option>
          </select>
        </div>

        <div className="rb-date-bar">
          <input
            type="date"
            className="rb-date-input"
            aria-label="Lọc theo ngày"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          {date && (
            <button
              type="button"
              className="rb-chip"
              onClick={() => setDate("")}
            >
              Xóa lọc ngày
            </button>
          )}
          <button
            type="button"
            className="rb-chip"
            onClick={() => void loadBookings()}
          >
            Làm mới
          </button>
        </div>
      </div>

      {notice && (
        <div className="rb-notice" role="status">
          <span>{notice}</span>
          <button
            type="button"
            aria-label="Đóng thông báo"
            onClick={() => setNotice("")}
          >
            ×
          </button>
        </div>
      )}

      {error && (
        <div className="rb-alert-error" role="alert">
          {error}
        </div>
      )}

      <div className="rb-table-card">
        <table className="rb-table rb-admin-table">
          <thead>
            <tr>
              <th scope="col">Phòng &amp; Thời gian</th>
              <th scope="col">Buổi học</th>
              <th scope="col">Chủ lịch</th>
              <th scope="col">Trạng thái / Lý do</th>
              <th scope="col">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5}>Đang tải danh sách lịch...</td>
              </tr>
            ) : bookings.length === 0 ? (
              <tr>
                <td colSpan={5}>Không có lịch nào khớp bộ lọc hiện tại.</td>
              </tr>
            ) : (
              bookings.map((item) => {
                const canRevoke =
                  item.status === "active" &&
                  new Date(item.endIso).getTime() > Date.now();
                return (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.roomName}</strong>
                      <small>
                        {item.date} · {item.startTime}–{item.endTime}
                      </small>
                    </td>
                    <td>
                      <strong>{item.title}</strong>
                      {item.purpose && <small>{item.purpose}</small>}
                    </td>
                    <td>
                      <strong>{item.ownerName}</strong>
                      <small>{item.ownerEmail}</small>
                    </td>
                    <td>
                      <span className={`rb-status-badge status-${item.status}`}>
                        {item.status === "active"
                          ? "Đang hoạt động"
                          : item.status === "cancelled"
                            ? "Đã hủy"
                            : "Đã thu hồi"}
                      </span>
                      {item.revokeReason && (
                        <small style={{ display: "block", marginTop: 4 }}>
                          Lý do: {item.revokeReason}
                          {item.revokedAt
                            ? ` (${formatTimestampVn(item.revokedAt)})`
                            : ""}
                        </small>
                      )}
                    </td>
                    <td>
                      {canRevoke ? (
                        <button
                          type="button"
                          className="rb-btn rb-btn-danger rb-btn-sm"
                          onClick={() => {
                            setRevokeTarget(item);
                            setRevokeReason("");
                            setRevokeError("");
                          }}
                        >
                          Thu hồi
                        </button>
                      ) : (
                        <span className="rb-empty-slot">—</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {revokeTarget && (
        <div
          className="rb-modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRevokeTarget(null);
          }}
        >
          <div
            className="rb-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-revoke-title"
          >
            <div className="rb-modal-head">
              <div>
                <span className="rb-tag">Thu hồi lịch phòng</span>
                <h2 id="admin-revoke-title">{revokeTarget.title}</h2>
              </div>
              <button
                type="button"
                className="rb-modal-close"
                aria-label="Đóng hộp thoại thu hồi"
                onClick={() => setRevokeTarget(null)}
              >
                ×
              </button>
            </div>

            <p className="rb-booking-meta" style={{ marginBottom: 12 }}>
              {revokeTarget.roomName} · {revokeTarget.date} ·{" "}
              {revokeTarget.startTime}–{revokeTarget.endTime} · Chủ lịch:{" "}
              <strong>{revokeTarget.ownerName}</strong>
            </p>

            {revokeError && (
              <div className="rb-alert-error" role="alert">
                {revokeError}
              </div>
            )}

            <form className="rb-form" onSubmit={handleRevokeSubmit}>
              <label className="rb-field">
                <span>Lý do thu hồi bắt buộc (5–300 ký tự)</span>
                <textarea
                  rows={3}
                  required
                  minLength={5}
                  maxLength={300}
                  value={revokeReason}
                  onChange={(e) => setRevokeReason(e.target.value)}
                  placeholder="Nhập lý do rõ ràng để hiển thị trong Lịch của tôi của sinh viên..."
                />
              </label>
              <div className="rb-modal-actions">
                <button
                  type="button"
                  className="rb-chip"
                  onClick={() => setRevokeTarget(null)}
                  disabled={submitting}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rb-btn rb-btn-danger"
                  disabled={submitting}
                >
                  {submitting ? "Đang thu hồi..." : "Xác nhận thu hồi"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

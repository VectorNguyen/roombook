import { useEffect, useState, type FormEvent } from "react";
import {
  api,
  ApiError,
  type PublicBookingDto,
  type UserDto,
} from "../lib/api";

interface BookingDetailModalProps {
  booking: PublicBookingDto | null;
  currentUser: UserDto | null;
  onClose: () => void;
  onChanged: (message: string) => void;
}

export function BookingDetailModal({
  booking,
  currentUser,
  onClose,
  onChanged,
}: BookingDetailModalProps) {
  const [revokeReason, setRevokeReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);

  useEffect(() => {
    setRevokeReason("");
    setError("");
    setConfirmCancel(false);
  }, [booking]);

  useEffect(() => {
    if (!booking) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [booking, onClose]);

  if (!booking) return null;

  const canCancel =
    booking.status === "active" &&
    booking.isOwner &&
    new Date(booking.startIso).getTime() > Date.now();

  const canRevoke =
    booking.status === "active" &&
    currentUser?.role === "admin" &&
    new Date(booking.endIso).getTime() > Date.now();

  async function handleCancel() {
    if (!booking) return;
    setError("");
    setSubmitting(true);
    try {
      await api.bookings.cancel(booking.id);
      onChanged(
        `Đã hủy lịch "${booking.title}" (${booking.roomName} · ${booking.startTime}–${booking.endTime}).`,
      );
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Không thể hủy lịch lúc này.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRevoke(e: FormEvent) {
    e.preventDefault();
    if (!booking) return;
    setError("");
    setSubmitting(true);
    try {
      await api.bookings.revoke(booking.id, revokeReason);
      onChanged(
        `Đã thu hồi lịch "${booking.title}" (${booking.roomName} · ${booking.startTime}–${booking.endTime}). Khung giờ đã được mở lại.`,
      );
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Không thể thu hồi lịch lúc này.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="rb-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="rb-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="detail-modal-title"
      >
        <div className="rb-modal-head">
          <div>
            <span className="rb-tag">
              {booking.roomName} · {booking.date}
            </span>
            <h2 id="detail-modal-title">{booking.title}</h2>
          </div>
          <button
            type="button"
            className="rb-modal-close"
            aria-label="Đóng chi tiết lịch"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <dl className="rb-detail-list">
          <div>
            <dt>Khung giờ</dt>
            <dd>
              {booking.startTime} – {booking.endTime} (Asia/Ho_Chi_Minh)
            </dd>
          </div>
          {booking.ownerName && (
            <div>
              <dt>Người đặt</dt>
              <dd>
                {booking.ownerName}
                {booking.isOwner ? " (Của tôi)" : ""}
              </dd>
            </div>
          )}
          {booking.purpose && (
            <div>
              <dt>Mục đích</dt>
              <dd>{booking.purpose}</dd>
            </div>
          )}
        </dl>

        {error && (
          <div className="rb-alert-error" role="alert">
            {error}
          </div>
        )}

        {canCancel && (
          <div className="rb-action-box">
            {!confirmCancel ? (
              <button
                type="button"
                className="rb-btn rb-btn-danger"
                onClick={() => setConfirmCancel(true)}
                disabled={submitting}
              >
                Hủy lịch của tôi
              </button>
            ) : (
              <div className="rb-confirm-row">
                <span>Xác nhận hủy lịch này? Khung giờ sẽ mở lại ngay.</span>
                <div className="rb-filter-group">
                  <button
                    type="button"
                    className="rb-chip"
                    onClick={() => setConfirmCancel(false)}
                    disabled={submitting}
                  >
                    Giữ lại
                  </button>
                  <button
                    type="button"
                    className="rb-btn rb-btn-danger"
                    onClick={handleCancel}
                    disabled={submitting}
                  >
                    {submitting ? "Đang hủy..." : "Xác nhận hủy"}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {canRevoke && (
          <form className="rb-revoke-box" onSubmit={handleRevoke}>
            <h3>Thu hồi lịch (Quản trị viên)</h3>
            <label className="rb-field">
              <span>Lý do thu hồi bắt buộc (5–300 ký tự)</span>
              <textarea
                rows={2}
                required
                minLength={5}
                maxLength={300}
                value={revokeReason}
                onChange={(e) => setRevokeReason(e.target.value)}
                placeholder="Ví dụ: Bảo trì thiết bị phòng học, ưu tiên sự kiện khoa..."
              />
            </label>
            <div className="rb-modal-actions">
              <button
                type="submit"
                className="rb-btn rb-btn-danger"
                disabled={submitting}
              >
                {submitting ? "Đang thu hồi..." : "Xác nhận thu hồi lịch"}
              </button>
            </div>
          </form>
        )}

        <div className="rb-modal-actions" style={{ marginTop: 12 }}>
          <button type="button" className="rb-chip" onClick={onClose}>
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}

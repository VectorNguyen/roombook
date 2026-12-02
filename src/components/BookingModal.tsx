import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError, type PublicBookingDto, type RoomDto } from "../lib/api";
import {
  addDaysVn,
  END_TIME_OPTIONS,
  getDefaultEndTime,
  getTodayVn,
  TIME_SLOTS_30M,
} from "../lib/time";

interface BookingModalProps {
  open: boolean;
  rooms: RoomDto[];
  defaultRoomId: string;
  defaultDate: string;
  defaultStartTime: string;
  onClose: () => void;
  onCreated: (booking: PublicBookingDto) => void;
}

export function BookingModal({
  open,
  rooms,
  defaultRoomId,
  defaultDate,
  defaultStartTime,
  onClose,
  onCreated,
}: BookingModalProps) {
  const [roomId, setRoomId] = useState(defaultRoomId);
  const [date, setDate] = useState(defaultDate);
  const [startTime, setStartTime] = useState(defaultStartTime);
  const [endTime, setEndTime] = useState(getDefaultEndTime(defaultStartTime));
  const [title, setTitle] = useState("");
  const [purpose, setPurpose] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setRoomId(defaultRoomId || rooms[0]?.id || "a");
    setDate(defaultDate);
    setStartTime(defaultStartTime);
    setEndTime(getDefaultEndTime(defaultStartTime));
    setTitle("");
    setPurpose("");
    setError("");
  }, [open, defaultRoomId, defaultDate, defaultStartTime, rooms]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const todayVn = getTodayVn();
  const maxDateVn = addDaysVn(todayVn, 14);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await api.bookings.create({
        roomId,
        date,
        startTime,
        endTime,
        title,
        purpose,
      });
      onCreated(res.booking);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Không thể tạo lịch lúc này. Vui lòng thử lại.",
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
        aria-labelledby="booking-modal-title"
      >
        <div className="rb-modal-head">
          <div>
            <span className="rb-tag">Đặt phòng · Asia/Ho_Chi_Minh</span>
            <h2 id="booking-modal-title">Tạo lịch đặt phòng</h2>
          </div>
          <button
            type="button"
            className="rb-modal-close"
            aria-label="Đóng hộp thoại đặt phòng"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        {error && (
          <div className="rb-alert-error" role="alert">
            {error}
          </div>
        )}

        <form className="rb-form" onSubmit={handleSubmit}>
          <div className="rb-form-row">
            <label className="rb-field">
              <span>Phòng học</span>
              <select
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                required
              >
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} · {r.capacity} chỗ ({r.location})
                  </option>
                ))}
              </select>
            </label>
            <label className="rb-field">
              <span>Ngày</span>
              <input
                type="date"
                value={date}
                min={todayVn}
                max={maxDateVn}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </label>
          </div>

          <div className="rb-form-row">
            <label className="rb-field">
              <span>Giờ bắt đầu</span>
              <select
                value={startTime}
                onChange={(e) => {
                  const next = e.target.value;
                  setStartTime(next);
                  if (endTime <= next) {
                    setEndTime(getDefaultEndTime(next));
                  }
                }}
              >
                {TIME_SLOTS_30M.map((slot) => (
                  <option key={slot} value={slot}>
                    {slot}
                  </option>
                ))}
              </select>
            </label>
            <label className="rb-field">
              <span>Giờ kết thúc</span>
              <select
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              >
                {END_TIME_OPTIONS.map((slot) => (
                  <option key={slot} value={slot}>
                    {slot}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="rb-field">
            <span>Tiêu đề buổi học (3–100 ký tự)</span>
            <input
              type="text"
              required
              minLength={3}
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: Học nhóm React, Sprint Planning..."
            />
          </label>

          <label className="rb-field">
            <span>Mục đích / Ghi chú (tùy chọn)</span>
            <textarea
              rows={2}
              maxLength={300}
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="Nội dung buổi học hoặc số thành viên tham gia..."
            />
          </label>

          <p className="rb-form-hint">
            Khung giờ hoạt động 07:00–21:00 · Thời lượng 30 phút – 3 giờ · Hai
            lịch liền kề được phép · Tối đa 3 lịch sắp tới/sinh viên.
          </p>

          <div className="rb-modal-actions">
            <button
              type="button"
              className="rb-chip"
              onClick={onClose}
              disabled={submitting}
            >
              Hủy
            </button>
            <button
              type="submit"
              className="rb-btn rb-btn-navy"
              disabled={submitting}
            >
              {submitting ? "Đang lưu lịch..." : "Xác nhận đặt phòng"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from "react";
import {
  api,
  ApiError,
  type PublicBookingDto,
  type RoomDto,
  type UserDto,
} from "../lib/api";
import {
  addDaysVn,
  calcSlotSpan,
  formatDisplayDateVn,
  getTodayVn,
  isSlotInPastVn,
  TIME_SLOTS_30M,
  timeToMinutes,
} from "../lib/time";
import { BookingDetailModal } from "./BookingDetailModal";
import { BookingModal } from "./BookingModal";

interface ScheduleViewProps {
  rooms: RoomDto[];
  currentUser: UserDto | null;
  roomFilter: string;
  onChangeRoomFilter: (roomId: string) => void;
  onRequireAuth: (message: string, onAfterLogin?: () => void) => void;
}

export function ScheduleView({
  rooms,
  currentUser,
  roomFilter,
  onChangeRoomFilter,
  onRequireAuth,
}: ScheduleViewProps) {
  const [date, setDate] = useState(getTodayVn());
  const [bookings, setBookings] = useState<PublicBookingDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [bookingModalState, setBookingModalState] = useState<{
    open: boolean;
    roomId: string;
    startTime: string;
  }>({ open: false, roomId: "a", startTime: "09:00" });
  const [selectedBooking, setSelectedBooking] =
    useState<PublicBookingDto | null>(null);
  const requestIdRef = useRef(0);

  const loadSchedule = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setError("");
    try {
      const res = await api.bookings.list(date, roomFilter);
      if (reqId !== requestIdRef.current) return;
      setBookings(res.bookings);
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      setError(
        err instanceof ApiError
          ? err.message
          : "Không thể tải lịch phòng từ máy chủ.",
      );
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [date, roomFilter]);

  useEffect(() => {
    void loadSchedule();
  }, [loadSchedule, currentUser?.id]);

  function openBookingFlow(targetRoomId: string, targetStartTime: string) {
    const resolvedRoom =
      targetRoomId !== "all" ? targetRoomId : rooms[0]?.id || "a";
    const openModal = () =>
      setBookingModalState({
        open: true,
        roomId: resolvedRoom,
        startTime: targetStartTime,
      });

    if (!currentUser) {
      onRequireAuth("Vui lòng đăng nhập để đặt phòng học.", openModal);
      return;
    }
    openModal();
  }

  const visibleRooms = rooms.filter(
    (item) => roomFilter === "all" || item.id === roomFilter,
  );

  return (
    <div>
      <div className="rb-subpage-head">
        <div className="rb-eyebrow">
          <span className="rb-eyebrow-line" />
          <span>Dữ liệu trực tiếp · Asia/Ho_Chi_Minh</span>
        </div>
        <h1>Lịch phòng học</h1>
        <p>
          Khung giờ 07:00 – 21:00 theo bước 30 phút. Bấm vào ô trống để đặt
          phòng hoặc bấm vào lịch đã đặt để xem chi tiết.
        </p>
      </div>

      <div className="rb-toolbar">
        <div
          className="rb-filter-group"
          role="group"
          aria-label="Lọc theo phòng"
        >
          <button
            type="button"
            className={`rb-chip ${roomFilter === "all" ? "active" : ""}`}
            onClick={() => onChangeRoomFilter("all")}
          >
            Tất cả phòng
          </button>
          {rooms.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`rb-chip ${roomFilter === item.id ? "active" : ""}`}
              onClick={() => onChangeRoomFilter(item.id)}
            >
              {item.name}
            </button>
          ))}
        </div>

        <div className="rb-date-bar">
          <button
            type="button"
            className="rb-chip"
            aria-label="Ngày hôm trước"
            onClick={() => setDate((prev) => addDaysVn(prev, -1))}
          >
            ‹ Hôm trước
          </button>
          <input
            type="date"
            className="rb-date-input"
            aria-label="Chọn ngày xem lịch"
            value={date}
            onChange={(e) => {
              if (e.target.value) setDate(e.target.value);
            }}
          />
          <button
            type="button"
            className="rb-chip"
            onClick={() => setDate(getTodayVn())}
          >
            Hôm nay
          </button>
          <button
            type="button"
            className="rb-chip"
            aria-label="Ngày hôm sau"
            onClick={() => setDate((prev) => addDaysVn(prev, 1))}
          >
            Ngày mai ›
          </button>
          <button
            type="button"
            className="rb-btn rb-btn-navy"
            onClick={() => {
              const firstFuture =
                TIME_SLOTS_30M.find((s) => !isSlotInPastVn(date, s)) ?? "09:00";
              openBookingFlow(roomFilter, firstFuture);
            }}
          >
            + Đặt phòng
          </button>
        </div>
      </div>

      <div className="rb-date-caption">
        <span>{formatDisplayDateVn(date)}</span>
        <span>
          {loading
            ? "Đang đồng bộ lịch..."
            : `${bookings.length} lịch đang hoạt động`}
        </span>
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
          <span>{error}</span>
          <button
            type="button"
            className="rb-chip"
            onClick={() => void loadSchedule()}
          >
            Thử lại
          </button>
        </div>
      )}

      <div className="rb-table-card">
        <table className="rb-table rb-table-30m">
          <caption>
            Lịch phòng thực tế ngày {date} (cuộn ngang để xem đủ 07:00 – 21:00)
          </caption>
          <thead>
            <tr>
              <th scope="col" className="rb-sticky-col">
                Phòng / giờ
              </th>
              {TIME_SLOTS_30M.map((slot) => (
                <th scope="col" key={slot}>
                  {slot}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading && visibleRooms.length === 0 ? (
              <tr>
                <td colSpan={TIME_SLOTS_30M.length + 1}>
                  Đang tải danh sách phòng...
                </td>
              </tr>
            ) : (
              visibleRooms.map((roomItem) => {
                const roomBookings = bookings.filter(
                  (b) => b.roomId === roomItem.id,
                );
                const cells = [];
                let i = 0;
                while (i < TIME_SLOTS_30M.length) {
                  const slot = TIME_SLOTS_30M[i];
                  const slotMin = timeToMinutes(slot);
                  const booking = roomBookings.find(
                    (b) => timeToMinutes(b.startTime) === slotMin,
                  );

                  if (booking) {
                    const span = Math.min(
                      calcSlotSpan(booking.startTime, booking.endTime),
                      TIME_SLOTS_30M.length - i,
                    );
                    cells.push(
                      <td key={slot} colSpan={span}>
                        <button
                          type="button"
                          className={`rb-slot rb-slot-btn ${booking.roomColor} ${booking.isOwner ? "rb-slot-owner" : ""}`}
                          onClick={() => setSelectedBooking(booking)}
                        >
                          <div className="rb-slot-top">
                            <strong>{booking.title}</strong>
                            {booking.isOwner && (
                              <span className="rb-owner-pill">Của tôi</span>
                            )}
                          </div>
                          <small>
                            {booking.startTime}–{booking.endTime}
                          </small>
                        </button>
                      </td>,
                    );
                    i += span;
                  } else {
                    const past = isSlotInPastVn(date, slot);
                    cells.push(
                      <td key={slot}>
                        {past ? (
                          <span className="rb-empty-slot rb-past-slot">—</span>
                        ) : (
                          <button
                            type="button"
                            className="rb-empty-slot-btn"
                            aria-label={`Đặt ${roomItem.name} lúc ${slot}`}
                            onClick={() => openBookingFlow(roomItem.id, slot)}
                          >
                            +
                          </button>
                        )}
                      </td>,
                    );
                    i += 1;
                  }
                }

                return (
                  <tr key={roomItem.id}>
                    <th scope="row" className="rb-sticky-col">
                      <strong>{roomItem.name}</strong>
                      <small>
                        {roomItem.capacity} chỗ · {roomItem.location}
                      </small>
                    </th>
                    {cells}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {!loading && !error && bookings.length === 0 && (
        <p className="rb-empty-note">
          Chưa có lịch đặt nào trong ngày {date}. Bấm vào dấu <strong>+</strong>{" "}
          trên bảng hoặc nút <strong>+ Đặt phòng</strong> để tạo lịch mới.
        </p>
      )}

      <div className="rb-panel-grid">
        <article className="rb-panel">
          <h3>Quy tắc đặt phòng</h3>
          <p>
            Hoạt động 07:00–21:00 (bước 30 phút). Thời lượng 30 phút – 3 giờ.
            Khoảng [start, end) cho phép 2 lịch liền kề; chống trùng trực tiếp
            tại database.
          </p>
        </article>
        <article className="rb-panel">
          <h3>Quyền sở hữu &amp; Thu hồi</h3>
          <p>
            Chỉ chủ lịch được hủy lịch của mình trước giờ bắt đầu. Quản trị viên
            có quyền thu hồi kèm lý do bắt buộc; khung giờ hủy/thu hồi mở lại
            ngay.
          </p>
        </article>
      </div>

      <BookingModal
        open={bookingModalState.open}
        rooms={rooms}
        defaultRoomId={bookingModalState.roomId}
        defaultDate={date}
        defaultStartTime={bookingModalState.startTime}
        onClose={() =>
          setBookingModalState((prev) => ({ ...prev, open: false }))
        }
        onCreated={(created) => {
          setBookingModalState((prev) => ({ ...prev, open: false }));
          setNotice(
            `Đặt thành công ${created.roomName} (${created.startTime}–${created.endTime}, ngày ${created.date}).`,
          );
          if (created.date === date) {
            void loadSchedule();
          } else {
            setDate(created.date);
          }
        }}
      />

      <BookingDetailModal
        booking={selectedBooking}
        currentUser={currentUser}
        onClose={() => setSelectedBooking(null)}
        onChanged={(msg) => {
          setSelectedBooking(null);
          setNotice(msg);
          void loadSchedule();
        }}
      />
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError, type MyBookingDto, type UserDto } from "../lib/api";
import { formatTimestampVn } from "../lib/time";

interface MyBookingsViewProps {
  currentUser: UserDto | null;
  onRequireAuth: (message: string) => void;
  onOpenSchedule: () => void;
}

export function MyBookingsView({
  currentUser,
  onRequireAuth,
  onOpenSchedule,
}: MyBookingsViewProps) {
  const [scope, setScope] = useState<"upcoming" | "history">("upcoming");
  const [bookings, setBookings] = useState<MyBookingDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  const loadMine = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    if (!currentUser) {
      setBookings([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await api.bookings.mine(scope);
      if (reqId !== requestIdRef.current) return;
      setBookings(res.bookings);
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      setError(
        err instanceof ApiError
          ? err.message
          : "Không thể tải danh sách lịch của bạn.",
      );
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [currentUser, scope]);

  useEffect(() => {
    void loadMine();
  }, [loadMine]);

  async function handleCancel(item: MyBookingDto) {
    setError("");
    setNotice("");
    setBusyId(item.id);
    try {
      await api.bookings.cancel(item.id);
      setNotice(
        `Đã hủy lịch "${item.title}" (${item.roomName} · ${item.startTime}–${item.endTime}). Khung giờ đã được giải phóng.`,
      );
      await loadMine();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Không thể hủy lịch lúc này.",
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <div className="rb-subpage-head">
        <div className="rb-eyebrow">
          <span className="rb-eyebrow-line" />
          <span>Quản lý cá nhân</span>
        </div>
        <h1>Lịch của tôi</h1>
        <p>
          Theo dõi các lịch đặt phòng sắp tới, hủy khi kế hoạch thay đổi và kiểm
          tra lịch sử hủy hoặc thu hồi.
        </p>
      </div>

      {!currentUser ? (
        <div className="rb-card-white rb-auth-prompt">
          <h2>Đăng nhập để xem lịch của bạn</h2>
          <p>
            Mọi lịch đặt đều gắn trực tiếp với tài khoản đã xác thực trên server
            để bảo vệ quyền sở hữu và quyền hủy.
          </p>
          <button
            type="button"
            className="rb-btn rb-btn-navy"
            onClick={() =>
              onRequireAuth("Vui lòng đăng nhập để xem mục Lịch của tôi.")
            }
          >
            Đăng nhập ngay
          </button>
        </div>
      ) : (
        <>
          <div className="rb-toolbar">
            <div className="rb-filter-group">
              <button
                type="button"
                className={`rb-chip ${scope === "upcoming" ? "active" : ""}`}
                onClick={() => setScope("upcoming")}
              >
                Sắp tới
              </button>
              <button
                type="button"
                className={`rb-chip ${scope === "history" ? "active" : ""}`}
                onClick={() => setScope("history")}
              >
                Lịch sử (Đã hủy &amp; Bị thu hồi)
              </button>
            </div>
            <button
              type="button"
              className="rb-btn rb-btn-navy"
              onClick={onOpenSchedule}
            >
              + Đặt lịch mới
            </button>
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

          {loading ? (
            <div className="rb-card-white">Đang tải danh sách lịch...</div>
          ) : bookings.length === 0 ? (
            <div className="rb-card-white rb-empty-box">
              <h3>
                {scope === "upcoming"
                  ? "Bạn chưa có lịch sắp tới nào"
                  : "Chưa có lịch sử đặt phòng"}
              </h3>
              <p>
                Chuyển sang Lịch phòng để kiểm tra khung giờ trống và đặt phòng
                học nhóm.
              </p>
              <button
                type="button"
                className="rb-btn rb-btn-navy"
                onClick={onOpenSchedule}
              >
                Xem lịch phòng
              </button>
            </div>
          ) : (
            <div className="rb-booking-list">
              {bookings.map((item) => {
                const canCancel =
                  item.status === "active" &&
                  new Date(item.startIso).getTime() > Date.now();
                const statusLabel =
                  item.status === "active"
                    ? new Date(item.endIso).getTime() <= Date.now()
                      ? "Đã hoàn thành"
                      : "Đang hoạt động"
                    : item.status === "cancelled"
                      ? "Đã hủy"
                      : "Bị thu hồi";

                return (
                  <article key={item.id} className="rb-card-white rb-booking-card">
                    <div className="rb-booking-card-top">
                      <div>
                        <span className={`rb-status-badge status-${item.status}`}>
                          {statusLabel}
                        </span>
                        <h3>{item.title}</h3>
                        <p className="rb-booking-meta">
                          <strong>{item.roomName}</strong> · Ngày {item.date} ·{" "}
                          {item.startTime}–{item.endTime}
                        </p>
                        {item.purpose && (
                          <p className="rb-booking-purpose">{item.purpose}</p>
                        )}
                      </div>

                      <div className="rb-booking-card-actions">
                        {canCancel &&
                          (confirmCancelId === item.id ? (
                            <>
                              <button
                                type="button"
                                className="rb-chip"
                                disabled={busyId === item.id}
                                onClick={() => setConfirmCancelId(null)}
                              >
                                Giữ lại
                              </button>
                              <button
                                type="button"
                                className="rb-btn rb-btn-danger"
                                disabled={busyId === item.id}
                                onClick={() => {
                                  setConfirmCancelId(null);
                                  void handleCancel(item);
                                }}
                              >
                                {busyId === item.id
                                  ? "Đang hủy..."
                                  : "Xác nhận hủy"}
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              className="rb-btn rb-btn-danger"
                              disabled={busyId === item.id}
                              onClick={() => setConfirmCancelId(item.id)}
                            >
                              Hủy lịch
                            </button>
                          ))}
                        {item.status !== "active" && (
                          <button
                            type="button"
                            className="rb-chip"
                            onClick={onOpenSchedule}
                          >
                            Đặt lại khung giờ
                          </button>
                        )}
                      </div>
                    </div>

                    {item.status === "cancelled" && item.cancelledAt && (
                      <p className="rb-booking-foot">
                        Đã tự hủy lúc {formatTimestampVn(item.cancelledAt)}
                      </p>
                    )}

                    {item.status === "revoked" && (
                      <div className="rb-revoked-banner" role="note">
                        <strong>Lý do thu hồi:</strong> {item.revokeReason}
                        <div className="rb-revoked-meta">
                          Thu hồi bởi{" "}
                          <strong>{item.revokedByName ?? "Quản trị viên"}</strong>
                          {item.revokedAt
                            ? ` lúc ${formatTimestampVn(item.revokedAt)}`
                            : ""}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}

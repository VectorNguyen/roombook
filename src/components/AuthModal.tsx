import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError, type UserDto } from "../lib/api";

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (user: UserDto) => void;
  promptMessage?: string;
}

export function AuthModal({
  open,
  onClose,
  onAuthenticated,
  promptMessage,
}: AuthModalProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res =
        mode === "login"
          ? await api.auth.login(email, password)
          : await api.auth.register(email, name, password);
      setEmail("");
      setName("");
      setPassword("");
      onAuthenticated(res.user);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Không thể kết nối máy chủ. Vui lòng thử lại.",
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
        aria-labelledby="auth-modal-title"
      >
        <div className="rb-modal-head">
          <div>
            <span className="rb-tag">Tài khoản RoomBook</span>
            <h2 id="auth-modal-title">
              {mode === "login" ? "Đăng nhập" : "Tạo tài khoản sinh viên"}
            </h2>
          </div>
          <button
            type="button"
            className="rb-modal-close"
            aria-label="Đóng hộp thoại đăng nhập"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        {promptMessage && (
          <div className="rb-notice" role="status">
            <span>{promptMessage}</span>
          </div>
        )}

        <div className="rb-filter-group" style={{ marginBottom: 16 }}>
          <button
            type="button"
            className={`rb-chip ${mode === "login" ? "active" : ""}`}
            onClick={() => {
              setMode("login");
              setError("");
            }}
          >
            Đăng nhập
          </button>
          <button
            type="button"
            className={`rb-chip ${mode === "register" ? "active" : ""}`}
            onClick={() => {
              setMode("register");
              setError("");
            }}
          >
            Đăng ký mới
          </button>
        </div>

        {error && (
          <div className="rb-alert-error" role="alert">
            {error}
          </div>
        )}

        <form className="rb-form" onSubmit={handleSubmit}>
          {mode === "register" && (
            <label className="rb-field">
              <span>Họ và tên</span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nguyễn Minh An"
              />
            </label>
          )}
          <label className="rb-field">
            <span>Email</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="sv1@roombook.edu.vn"
            />
          </label>
          <label className="rb-field">
            <span>Mật khẩu</span>
            <input
              type="password"
              required
              minLength={8}
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Tối thiểu 8 ký tự"
            />
          </label>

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
              {submitting
                ? "Đang xử lý..."
                : mode === "login"
                  ? "Đăng nhập"
                  : "Tạo tài khoản"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

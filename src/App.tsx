import { useEffect, useLayoutEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { AdminBookingsView } from "./components/AdminBookingsView";
import { AuthModal } from "./components/AuthModal";
import { MyBookingsView } from "./components/MyBookingsView";
import { ScheduleView } from "./components/ScheduleView";
import { features } from "./data";
import { api, type RoomDto, type UserDto } from "./lib/api";
import "./App.css";

gsap.registerPlugin(ScrollTrigger);

type View = "overview" | "schedule" | "my-bookings" | "admin" | "learning";

const IMAGES = {
  hero: "https://lh3.googleusercontent.com/aida-public/AB6AXuAOLWpCFHlZLUoxLjS0zyOxuOeXZxPej026bb4IA6PcAOryU6m2H4kJjM-aT9_KoznVlDY0L3E4Uu9fyXBfC6pQkO6T2i7f4HjA_03j0PxdSIrfqIPDizlJXoi1sl5j8U8DpTZ7c6TMi9Q0wk39D78P-RQtWdCA2CsfKipu1vSD8jttmHfNFh1N3wqG5Vm47tpu0Iaz9kcSH10igi9l0ke6CSgZTBLjy7nLAb0TRNrrXJI_aPFwkSUWIRVejpsnazw",
  roomA:
    "https://lh3.googleusercontent.com/aida-public/AB6AXuBNYg1_Rv_fvEEGvBaBj3V1-thJ1UPgoNN9EgYaH4UTI3pJiDNb-yRaRrazj5XA3e6mvsDydKpT7YHX1Lt08sNTsMGelGC2d1l7iKdmHcWB6XkjpAqn3AFF7gXvJMcgK9tJ9XVWvJkPxpM_puj90j6pXQC76Ks07UbNw4dc3NsHwe5oFKMKklrEyR-iWh51nAzCpjuH_8U2Qc-bMk-D8D8bQKqvZmmZWtr-dbWTIna1DxC4v9FZEGuf_6I9scfUYDo",
  roomC:
    "https://lh3.googleusercontent.com/aida-public/AB6AXuBCz79fMT4crxP8MwUSQCQrbvD3gkR5zXRedHWDmo9GOzQlA40kNjxX908a2VLuDKeb4R8qaLH3avTBqNERk3thETibZ2r1LaIJ0-88y6repB6HBtgiRtBhOxH8leyu4X5uCEuXQZyOgZcixLOi3oL5261SKlEKytecNUslG8NcY98wwnuvdlPvSLgYJteMqqhaRCQ9dB_5umWTyKE0LbS-vpxX5nE-fDSv04wZjAgXbubBsfZU_b2me7tcf_Uir1A",
};

const ROOM_IMAGE_MAP: Record<string, string> = {
  a: IMAGES.roomA,
  b: IMAGES.hero,
  c: IMAGES.roomC,
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

function Icon({
  name,
  size = 20,
}: {
  name:
    | "search"
    | "arrow"
    | "compass"
    | "calendar"
    | "shield"
    | "room"
    | "grid"
    | "clock"
    | "pin"
    | "chevron-left"
    | "chevron-right"
    | "route"
    | "bookmark"
    | "user-check";
  size?: number;
}) {
  const props = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };

  switch (name) {
    case "search":
      return (
        <svg {...props}>
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
      );
    case "arrow":
      return (
        <svg {...props}>
          <path d="M5 12h14" />
          <path d="m13 6 6 6-6 6" />
        </svg>
      );
    case "compass":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <polygon points="15.5 8.5 13.5 13.5 8.5 15.5 10.5 10.5 15.5 8.5" />
        </svg>
      );
    case "calendar":
      return (
        <svg {...props}>
          <rect x="3" y="4" width="18" height="17" rx="3" />
          <path d="M8 2v4M16 2v4M3 10h18" />
        </svg>
      );
    case "shield":
      return (
        <svg {...props}>
          <path d="M12 3 4 6v6c0 5 3.4 8.6 8 10 4.6-1.4 8-5 8-10V6l-8-3Z" />
          <path d="m9.5 12 1.8 1.8 3.7-3.8" />
        </svg>
      );
    case "room":
      return (
        <svg {...props}>
          <path d="M4 20V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v15" />
          <path d="M16 11h2a2 2 0 0 1 2 2v7" />
          <path d="M2 20h20" />
          <path d="M11 11h.01" />
        </svg>
      );
    case "grid":
      return (
        <svg {...props}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case "clock":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
    case "pin":
      return (
        <svg {...props}>
          <path d="M12 21s6-5.4 6-10a6 6 0 1 0-12 0c0 4.6 6 10 6 10Z" />
          <circle cx="12" cy="11" r="2" />
        </svg>
      );
    case "chevron-left":
      return (
        <svg {...props}>
          <path d="m15 18-6-6 6-6" />
        </svg>
      );
    case "chevron-right":
      return (
        <svg {...props}>
          <path d="m9 18 6-6-6-6" />
        </svg>
      );
    case "route":
      return (
        <svg {...props}>
          <circle cx="6" cy="18" r="2.5" />
          <circle cx="18" cy="6" r="2.5" />
          <path d="M8.5 18H14a3 3 0 0 0 0-6H10a3 3 0 0 1 0-6h5.5" />
        </svg>
      );
    case "bookmark":
      return (
        <svg {...props}>
          <path d="M6 4h12v17l-6-4-6 4V4Z" />
        </svg>
      );
    case "user-check":
      return (
        <svg {...props}>
          <circle cx="9" cy="8" r="3.5" />
          <path d="M3 19a6 6 0 0 1 12 0" />
          <path d="m16 11 2 2 4-4" />
        </svg>
      );
  }
}

function App() {
  const [view, setView] = useState<View>("overview");
  const [room, setRoom] = useState("all");
  const [rooms, setRooms] = useState<RoomDto[]>([]);
  const [currentUser, setCurrentUser] = useState<UserDto | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authPrompt, setAuthPrompt] = useState("");
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCardOffset, setActiveCardOffset] = useState(0);
  const pendingAfterLoginRef = useRef<(() => void) | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    void api.rooms
      .list()
      .then((res) => {
        if (active) setRooms(res.rooms);
      })
      .catch(() => {
        // ScheduleView surfaces live API errors cleanly
      });

    void api.auth
      .me()
      .then((res) => {
        if (active) setCurrentUser(res.user);
      })
      .catch(() => {
        if (active) setCurrentUser(null);
      });

    return () => {
      active = false;
    };
  }, []);

  useLayoutEffect(() => {
    const mm = gsap.matchMedia();
    const ctx = gsap.context(() => {
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        if (view === "overview") {
          const heroTl = gsap.timeline({ defaults: { ease: "power3.out" } });
          heroTl
            .from(".js-hero-bg", { scale: 1.08, duration: 1.2 })
            .from(
              ".js-hero-item",
              { y: 28, opacity: 0, duration: 0.75, stagger: 0.1 },
              "-=0.9",
            );
        }

        gsap.utils.toArray<HTMLElement>(".js-reveal").forEach((el) => {
          gsap.from(el, {
            y: 34,
            opacity: 0,
            duration: 0.75,
            ease: "power2.out",
            clearProps: "transform",
            scrollTrigger: {
              trigger: el,
              start: "top 86%",
              once: true,
            },
          });
        });

        gsap.utils.toArray<HTMLElement>(".js-stagger-group").forEach((group) => {
          const items = group.querySelectorAll(".js-stagger-item");
          if (!items.length) return;
          gsap.from(items, {
            y: 38,
            opacity: 0,
            scale: 0.97,
            duration: 0.7,
            stagger: 0.12,
            ease: "power2.out",
            clearProps: "transform",
            scrollTrigger: {
              trigger: group,
              start: "top 84%",
              once: true,
            },
          });
        });
      });
    }, rootRef);

    return () => {
      ctx.revert();
      mm.revert();
    };
  }, [view]);

  function navigateTo(nextView: View, roomFilter = "all") {
    setView(nextView);
    setRoom(roomFilter);
    setUserMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function scrollToSection(id: string) {
    if (view !== "overview") {
      setView("overview");
      setTimeout(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
      }, 60);
      return;
    }
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  }

  function requestAuth(message = "", afterLogin?: () => void) {
    pendingAfterLoginRef.current = afterLogin ?? null;
    setAuthPrompt(message);
    setAuthModalOpen(true);
  }

  async function handleLogout() {
    setUserMenuOpen(false);
    try {
      await api.auth.logout();
    } catch {
      // Ignore if session already expired
    }
    setCurrentUser(null);
    if (view === "admin") {
      setView("overview");
    }
  }

  const featuredCards = [
    ...rooms.map((r) => ({
      id: r.id,
      badge: `${r.location} · ${r.capacity} chỗ`,
      title: r.name,
      subtitle: "Xem lịch trống & đặt phòng",
      location: `Khu học tập · ${r.location}`,
      image: ROOM_IMAGE_MAP[r.id] ?? IMAGES.roomA,
    })),
    {
      id: "all",
      badge: "07:00 – 21:00",
      title: "Tất cả phòng học",
      subtitle: "Lịch trực tiếp theo bước 30 phút",
      location: "Toàn bộ khuôn viên",
      image: IMAGES.roomA,
    },
  ];

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleFeatured = featuredCards.filter(
    (card) =>
      !normalizedQuery ||
      card.title.toLowerCase().includes(normalizedQuery) ||
      card.subtitle.toLowerCase().includes(normalizedQuery) ||
      card.location.toLowerCase().includes(normalizedQuery) ||
      card.badge.toLowerCase().includes(normalizedQuery),
  );

  const orderedFeatured =
    visibleFeatured.length > 1 && activeCardOffset > 0
      ? [
          ...visibleFeatured.slice(activeCardOffset % visibleFeatured.length),
          ...visibleFeatured.slice(0, activeCardOffset % visibleFeatured.length),
        ]
      : visibleFeatured;

  return (
    <div className="rb-page" ref={rootRef}>
      <header className="rb-header">
        <div className="rb-container rb-header-inner">
          <div className="rb-header-left">
            <button
              type="button"
              className="rb-logo"
              onClick={() => navigateTo("overview")}
            >
              RoomBook<span>.</span>
            </button>
            <nav className="rb-nav" aria-label="Điều hướng chính">
              <button
                type="button"
                className={`rb-nav-link ${view === "overview" ? "active" : ""}`}
                onClick={() => navigateTo("overview")}
              >
                Tổng quan
              </button>
              <button
                type="button"
                className="rb-nav-link"
                onClick={() => scrollToSection("rooms-showcase")}
              >
                Phòng học
              </button>
              <button
                type="button"
                className={`rb-nav-link ${view === "schedule" ? "active" : ""}`}
                onClick={() => navigateTo("schedule")}
              >
                Lịch phòng
              </button>
              <button
                type="button"
                className={`rb-nav-link ${view === "my-bookings" ? "active" : ""}`}
                onClick={() => navigateTo("my-bookings")}
              >
                Lịch của tôi
              </button>
              {currentUser?.role === "admin" && (
                <button
                  type="button"
                  className={`rb-nav-link ${view === "admin" ? "active" : ""}`}
                  onClick={() => navigateTo("admin")}
                >
                  Quản trị
                </button>
              )}
            </nav>
          </div>

          <div className="rb-header-right">
            <label className="rb-search" aria-label="Tìm kiếm phòng học">
              <Icon name="search" size={16} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (view !== "overview") setView("overview");
                }}
                placeholder="Tìm phòng học, tầng, sức chứa..."
              />
            </label>
            <button
              type="button"
              className="rb-btn rb-btn-navy rb-header-cta"
              onClick={() => navigateTo("schedule")}
            >
              Đặt phòng ngay
            </button>

            {currentUser ? (
              <div className="rb-user-menu-wrap">
                <button
                  type="button"
                  className="rb-avatar-btn"
                  aria-label="Mở thực đơn tài khoản"
                  aria-expanded={userMenuOpen}
                  title={`${currentUser.name} · ${currentUser.role === "admin" ? "Quản trị" : "Sinh viên"}`}
                  onClick={() => setUserMenuOpen((prev) => !prev)}
                >
                  {getInitials(currentUser.name)}
                </button>
                {userMenuOpen && (
                  <div className="rb-user-dropdown" role="menu">
                    <div className="rb-user-dropdown-info">
                      <strong>{currentUser.name}</strong>
                      <span>{currentUser.email}</span>
                      <span className="rb-role-pill">
                        {currentUser.role === "admin"
                          ? "Quản trị viên"
                          : "Sinh viên"}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="rb-dropdown-item"
                      onClick={() => navigateTo("my-bookings")}
                    >
                      Lịch của tôi
                    </button>
                    {currentUser.role === "admin" && (
                      <button
                        type="button"
                        className="rb-dropdown-item"
                        onClick={() => navigateTo("admin")}
                      >
                        Quản trị &amp; Thu hồi
                      </button>
                    )}
                    <button
                      type="button"
                      className="rb-dropdown-item rb-dropdown-danger"
                      onClick={() => void handleLogout()}
                    >
                      Đăng xuất
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                className="rb-chip"
                onClick={() => requestAuth()}
              >
                Đăng nhập
              </button>
            )}
          </div>
        </div>
      </header>

      <nav className="rb-mobile-nav" aria-label="Điều hướng di động">
        <div className="rb-container rb-mobile-nav-inner">
          <button
            type="button"
            className={`rb-chip ${view === "overview" ? "active" : ""}`}
            onClick={() => navigateTo("overview")}
          >
            Tổng quan
          </button>
          <button
            type="button"
            className={`rb-chip ${view === "schedule" ? "active" : ""}`}
            onClick={() => navigateTo("schedule")}
          >
            Lịch phòng
          </button>
          <button
            type="button"
            className={`rb-chip ${view === "my-bookings" ? "active" : ""}`}
            onClick={() => navigateTo("my-bookings")}
          >
            Lịch của tôi
          </button>
          {currentUser?.role === "admin" && (
            <button
              type="button"
              className={`rb-chip ${view === "admin" ? "active" : ""}`}
              onClick={() => navigateTo("admin")}
            >
              Quản trị
            </button>
          )}
        </div>
      </nav>

      <main className="rb-main">
        <div className="rb-container">
          {view === "overview" && (
            <div className="rb-stack">
              {/* 1. Hero Section */}
              <section className="rb-hero">
                <div
                  className="rb-hero-bg js-hero-bg"
                  style={{ backgroundImage: `url(${IMAGES.hero})` }}
                />
                <div className="rb-hero-overlay" />
                <div className="rb-hero-content">
                  <div className="rb-hero-pill js-hero-item">
                    <span className="rb-hero-dot" />
                    <span>Campus Edition · Live MVP</span>
                  </div>
                  <div className="rb-hero-title-row js-hero-item">
                    <h1 className="rb-hero-title">ROOMBOOK</h1>
                    <span className="rb-hero-badge">Khuôn viên số</span>
                  </div>
                  <p className="rb-hero-sub js-hero-item">
                    Đúng phòng. Đúng giờ. Sẵn sàng cộng tác. RoomBook giúp sinh
                    viên tìm phòng, xem lịch trực tiếp và đặt không gian cho
                    buổi học nhóm tiếp theo.
                  </p>
                  <div className="rb-hero-actions js-hero-item">
                    <button
                      type="button"
                      className="rb-btn rb-btn-white"
                      onClick={() => navigateTo("schedule")}
                    >
                      <span>Đặt phòng ngay</span>
                      <Icon name="arrow" size={16} />
                    </button>
                    <button
                      type="button"
                      className="rb-btn rb-btn-glass"
                      onClick={() => scrollToSection("rooms-showcase")}
                    >
                      Khám phá phòng học
                    </button>
                  </div>
                </div>
              </section>

              {/* 2. Value Proposition & Stacked Feature Cards */}
              <section className="rb-split">
                <div className="js-reveal">
                  <div className="rb-eyebrow">
                    <span className="rb-eyebrow-line" />
                    <span>Tiện ích tối ưu</span>
                  </div>
                  <h2 className="rb-h2">
                    Tại sao sinh viên chọn RoomBook cho mỗi buổi học nhóm
                  </h2>
                  <p className="rb-lead">
                    Từ không gian yên tĩnh đến phòng thảo luận nhóm, RoomBook
                    giúp tìm phòng theo nhu cầu, kiểm tra lịch trống và ngăn
                    trùng giờ chính xác đến từng phút.
                  </p>
                  <div className="rb-icon-pills" aria-hidden="true">
                    <span className="rb-icon-circle">
                      <Icon name="compass" size={18} />
                    </span>
                    <span className="rb-icon-circle">
                      <Icon name="calendar" size={18} />
                    </span>
                    <span className="rb-icon-circle">
                      <Icon name="shield" size={18} />
                    </span>
                  </div>
                  <div className="rb-stats">
                    <div>
                      <span className="rb-stat-icon">
                        <Icon name="room" size={16} />
                      </span>
                      <div className="rb-stat-val">
                        {rooms.length || 3} Phòng
                      </div>
                      <div className="rb-stat-label">Tầng 2 &amp; Tầng 3</div>
                    </div>
                    <div>
                      <span className="rb-stat-icon">
                        <Icon name="grid" size={16} />
                      </span>
                      <div className="rb-stat-val">9 Mô-đun</div>
                      <div className="rb-stat-label">MVP chạy thật</div>
                    </div>
                    <div>
                      <span className="rb-stat-icon">
                        <Icon name="clock" size={16} />
                      </span>
                      <div className="rb-stat-val">07–21h</div>
                      <div className="rb-stat-label">Bước 30 phút · VN</div>
                    </div>
                  </div>
                </div>

                <div className="rb-feature-stack js-stagger-group">
                  {features.slice(0, 3).map((item, idx) => (
                    <article
                      key={item.title}
                      className="rb-slate-card js-stagger-item"
                    >
                      <div className="rb-slate-icon-box">
                        <Icon
                          name={
                            idx === 0
                              ? "search"
                              : idx === 1
                                ? "calendar"
                                : "clock"
                          }
                          size={24}
                        />
                      </div>
                      <div>
                        <h3>{item.title}</h3>
                        <p>{item.description}</p>
                      </div>
                    </article>
                  ))}
                </div>
              </section>

              {/* 3. Featured Rooms Showcase */}
              <section id="rooms-showcase" className="rb-showcase js-reveal">
                <div className="rb-showcase-head">
                  <div>
                    <div className="rb-eyebrow">
                      <span>Không gian học tập</span>
                    </div>
                    <h2 className="rb-h2" style={{ marginBottom: 0 }}>
                      Không gian học nổi bật
                    </h2>
                  </div>
                  <p>
                    Từ phòng cá nhân yên tĩnh đến phòng họp nhóm lớn, chọn nơi
                    phù hợp nhất cho nhu cầu trao đổi chuyên đề của bạn.
                  </p>
                </div>

                <div className="rb-room-grid js-stagger-group">
                  {orderedFeatured.length > 0 ? (
                    orderedFeatured.map((card) => (
                      <button
                        key={card.id}
                        type="button"
                        className="rb-room-card js-stagger-item"
                        onClick={() => navigateTo("schedule", card.id)}
                      >
                        <div
                          className="rb-room-card-bg"
                          style={{ backgroundImage: `url(${card.image})` }}
                        />
                        <div className="rb-room-card-grad" />
                        <div className="rb-room-card-top">
                          <span className="rb-room-pill">{card.badge}</span>
                        </div>
                        <div className="rb-room-card-bottom">
                          <h3>{card.title}</h3>
                          <p>{card.subtitle}</p>
                          <span className="rb-room-loc">
                            <Icon name="pin" size={14} />
                            <span>{card.location}</span>
                          </span>
                        </div>
                      </button>
                    ))
                  ) : (
                    <p style={{ gridColumn: "1 / -1", color: "var(--slate)" }}>
                      Không tìm thấy phòng phù hợp với từ khóa "{searchQuery}".
                    </p>
                  )}
                </div>

                <div className="rb-showcase-foot">
                  <button
                    type="button"
                    className="rb-btn rb-btn-navy"
                    onClick={() => navigateTo("schedule")}
                  >
                    Xem lịch phòng
                  </button>
                  <div className="rb-arrow-group">
                    <button
                      type="button"
                      className="rb-circle-arrow"
                      aria-label="Xoay thẻ phòng sang trái"
                      onClick={() =>
                        setActiveCardOffset((prev) =>
                          prev === 0 ? featuredCards.length - 1 : prev - 1,
                        )
                      }
                    >
                      <Icon name="chevron-left" size={18} />
                    </button>
                    <button
                      type="button"
                      className="rb-circle-arrow"
                      aria-label="Xoay thẻ phòng sang phải"
                      onClick={() =>
                        setActiveCardOffset(
                          (prev) => (prev + 1) % Math.max(1, featuredCards.length),
                        )
                      }
                    >
                      <Icon name="chevron-right" size={18} />
                    </button>
                  </div>
                </div>
              </section>

              {/* 4. Capabilities & Roadmap Bento */}
              <section
                id="bento-features"
                className="rb-bento js-stagger-group"
              >
                <div className="rb-bento-slate js-stagger-item">
                  <div>
                    <span className="rb-bento-icon-soft">
                      <Icon name="route" size={20} />
                    </span>
                    <h3>Chức năng &amp; Vận hành</h3>
                    <p>
                      Kết nối trực tiếp Supabase PostgreSQL &amp; Vercel API với
                      xác thực phiên, chống trùng đồng thời, quyền sở hữu và thu
                      hồi minh bạch.
                    </p>
                  </div>
                  <div style={{ paddingTop: 24 }}>
                    <button
                      type="button"
                      className="rb-btn rb-btn-navy"
                      onClick={() => navigateTo("my-bookings")}
                    >
                      Xem lịch của tôi
                    </button>
                  </div>
                </div>

                <article className="rb-bento-photo js-stagger-item">
                  <div
                    className="rb-bento-photo-bg"
                    style={{ backgroundImage: `url(${IMAGES.roomA})` }}
                  />
                  <div className="rb-bento-photo-grad" />
                  <span className="rb-bento-badge">
                    <Icon name="clock" size={20} />
                  </span>
                  <div className="rb-bento-photo-text">
                    <h4>{features[2].title}</h4>
                    <p>{features[2].description}</p>
                  </div>
                </article>

                <article className="rb-bento-photo js-stagger-item">
                  <div
                    className="rb-bento-photo-bg"
                    style={{ backgroundImage: `url(${IMAGES.roomC})` }}
                  />
                  <div className="rb-bento-photo-grad" />
                  <span className="rb-bento-badge">
                    <Icon name="bookmark" size={20} />
                  </span>
                  <div className="rb-bento-photo-text">
                    <h4>Quản lý &amp; Lưu lịch thật</h4>
                    <p>
                      Xem lại lịch đã đặt, hủy khi kế hoạch thay đổi và theo dõi
                      rõ lý do nếu quản trị viên thu hồi phòng.
                    </p>
                  </div>
                </article>
              </section>

              {/* 5. 3-Step Booking */}
              <section className="rb-steps-section js-reveal">
                <div className="rb-eyebrow" style={{ justifyContent: "center" }}>
                  <span>Quy trình đơn giản</span>
                </div>
                <h2 className="rb-h2">Đặt phòng dễ dàng chỉ với 3 bước.</h2>

                <div className="rb-steps-grid js-stagger-group">
                  <div className="rb-step-item js-stagger-item">
                    <span className="rb-step-circle">
                      <Icon name="search" size={26} />
                    </span>
                    <h3>1. Tìm không gian</h3>
                    <p>Xem phòng theo nhu cầu, sức chứa và vị trí tầng học.</p>
                  </div>
                  <div className="rb-step-item js-stagger-item">
                    <span className="rb-step-circle">
                      <Icon name="calendar" size={26} />
                    </span>
                    <h3>2. Chọn thời gian</h3>
                    <p>Kiểm tra lịch trống trước khi đặt để tránh chồng chéo.</p>
                  </div>
                  <div className="rb-step-item js-stagger-item">
                    <span className="rb-step-circle">
                      <Icon name="user-check" size={26} />
                    </span>
                    <h3>3. Quản lý lịch hẹn</h3>
                    <p>Xem và hủy lịch của mình linh hoạt khi cần thiết.</p>
                  </div>
                </div>
              </section>
            </div>
          )}

          {view === "schedule" && (
            <ScheduleView
              rooms={rooms}
              currentUser={currentUser}
              roomFilter={room}
              onChangeRoomFilter={setRoom}
              onRequireAuth={requestAuth}
            />
          )}

          {view === "my-bookings" && (
            <MyBookingsView
              currentUser={currentUser}
              onRequireAuth={(msg) => requestAuth(msg)}
              onOpenSchedule={() => navigateTo("schedule")}
            />
          )}

          {view === "admin" && (
            <AdminBookingsView rooms={rooms} currentUser={currentUser} />
          )}

          {view === "learning" && (
            <div className="rb-stack" style={{ gap: 48 }}>
              <div className="rb-subpage-head js-reveal">
                <div className="rb-eyebrow">
                  <span className="rb-eyebrow-line" />
                  <span>Learn by building</span>
                </div>
                <h1>Từ bản giới thiệu đến chức năng chạy thật.</h1>
                <p>
                  RoomBook MVP hoàn chỉnh luồng UI–API–Supabase PostgreSQL và
                  deploy trên Vercel.
                </p>
              </div>

              <section className="js-reveal">
                <div className="rb-eyebrow">
                  <span className="rb-eyebrow-line" />
                  <span>Phạm vi sản phẩm</span>
                </div>
                <h2 className="rb-h2">6 nhóm chức năng cốt lõi.</h2>
                <div className="rb-grid-3 js-stagger-group">
                  {features.map((item) => (
                    <article
                      key={item.title}
                      className="rb-card-white js-stagger-item"
                    >
                      <span className="rb-tag">{item.icon}</span>
                      <h3>{item.title}</h3>
                      <p>{item.description}</p>
                      <div className="rb-rule-foot">{item.rule}</div>
                    </article>
                  ))}
                </div>
              </section>
            </div>
          )}
        </div>
      </main>

      <footer className="rb-footer">
        <div className="rb-container">
          <div className="rb-footer-grid">
            <div>
              <div className="rb-logo" style={{ marginBottom: 10 }}>
                RoomBook<span>.</span>
              </div>
              <p style={{ fontSize: 13.5, color: "var(--slate-muted)" }}>
                Không gian tốt, ý tưởng hay. Nền tảng tra cứu và đặt phòng học
                nhóm cho sinh viên — chạy thật trên Vercel &amp; Supabase.
              </p>
            </div>
            <div>
              <h4>Phòng học</h4>
              <ul>
                {(rooms.length > 0
                  ? rooms
                  : [
                      { id: "a", name: "Phòng A", capacity: 6, location: "Tầng 2", colorToken: "mint" },
                      { id: "b", name: "Phòng B", capacity: 10, location: "Tầng 2", colorToken: "blue" },
                      { id: "c", name: "Phòng C", capacity: 4, location: "Tầng 3", colorToken: "sand" },
                    ]
                ).map((item) => (
                  <li key={item.id}>
                    {item.name} · {item.capacity} chỗ · {item.location}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h4>Điều hướng</h4>
              <ul>
                <li>
                  <button
                    type="button"
                    className="rb-nav-link"
                    onClick={() => navigateTo("overview")}
                  >
                    Tổng quan
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    className="rb-nav-link"
                    onClick={() => navigateTo("schedule")}
                  >
                    Lịch phòng
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    className="rb-nav-link"
                    onClick={() => navigateTo("my-bookings")}
                  >
                    Lịch của tôi
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    className="rb-nav-link"
                    onClick={() => navigateTo("learning")}
                  >
                    Lộ trình phát triển
                  </button>
                </li>
              </ul>
            </div>
            <div>
              <h4>Phạm vi MVP</h4>
              <ul>
                <li>Xác thực phiên HttpOnly</li>
                <li>Chống trùng đồng thời DB</li>
                <li>Sở hữu, Hủy &amp; Thu hồi</li>
              </ul>
            </div>
          </div>
          <div className="rb-footer-bottom">
            <span>© 2026 RoomBook. MVP · Vercel + Supabase.</span>
            <span>Thiết kế Google Stitch · Hiệu ứng GSAP ScrollTrigger</span>
          </div>
        </div>
      </footer>

      <AuthModal
        open={authModalOpen}
        promptMessage={authPrompt}
        onClose={() => {
          setAuthModalOpen(false);
          pendingAfterLoginRef.current = null;
        }}
        onAuthenticated={(user) => {
          setCurrentUser(user);
          setAuthModalOpen(false);
          setAuthPrompt("");
          const nextAction = pendingAfterLoginRef.current;
          pendingAfterLoginRef.current = null;
          if (nextAction) nextAction();
        }}
      />
    </div>
  );
}

export default App;

CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email         TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('student', 'admin')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sessions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL UNIQUE,
  expires_at  TIMESTAMPTZ NOT NULL,
  revoked_at  TIMESTAMPTZ NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rooms (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  capacity    INTEGER NOT NULL CHECK (capacity > 0),
  location    TEXT NOT NULL,
  color_token TEXT NOT NULL DEFAULT 'mint',
  is_active   BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS bookings (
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

CREATE INDEX IF NOT EXISTS idx_bookings_room_time
  ON bookings (room_id, start_time)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_bookings_user_status
  ON bookings (user_id, status, start_time DESC);

CREATE INDEX IF NOT EXISTS idx_sessions_user
  ON sessions (user_id)
  WHERE revoked_at IS NULL;

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;

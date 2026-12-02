export interface UserDto {
  id: string;
  email: string;
  name: string;
  role: "student" | "admin";
}

export interface RoomDto {
  id: string;
  name: string;
  capacity: number;
  location: string;
  colorToken: string;
}

export interface PublicBookingDto {
  id: string;
  roomId: string;
  roomName: string;
  roomColor: string;
  title: string;
  purpose: string;
  date: string;
  startTime: string;
  endTime: string;
  startIso: string;
  endIso: string;
  status: "active" | "cancelled" | "revoked";
  isOwner: boolean;
  ownerName?: string;
}

export interface MyBookingDto extends PublicBookingDto {
  cancelledAt: string | null;
  revokedAt: string | null;
  revokeReason: string | null;
  revokedByName: string | null;
}

export interface AdminBookingDto {
  id: string;
  roomId: string;
  roomName: string;
  roomColor: string;
  title: string;
  purpose: string;
  date: string;
  startTime: string;
  endTime: string;
  startIso: string;
  endIso: string;
  status: "active" | "cancelled" | "revoked";
  ownerName: string;
  ownerEmail: string;
  cancelledAt: string | null;
  revokedAt: string | null;
  revokeReason: string | null;
  revokedByName: string | null;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  });

  const payload = (await res.json().catch(() => ({}))) as {
    error?: { code?: string; message?: string };
  };

  if (!res.ok) {
    throw new ApiError(
      res.status,
      payload.error?.code ?? "REQUEST_FAILED",
      payload.error?.message ?? "Yêu cầu không thành công. Vui lòng thử lại.",
    );
  }

  return payload as T;
}

export const api = {
  auth: {
    me: () => requestJson<{ user: UserDto }>("/api/auth/me"),
    login: (email: string, password: string) =>
      requestJson<{ user: UserDto }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      }),
    register: (email: string, name: string, password: string) =>
      requestJson<{ user: UserDto }>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({ email, name, password }),
      }),
    logout: () =>
      requestJson<{ ok: boolean }>("/api/auth/logout", {
        method: "POST",
      }),
  },
  rooms: {
    list: () => requestJson<{ rooms: RoomDto[] }>("/api/rooms"),
  },
  bookings: {
    list: (date: string, roomId = "all") => {
      const qs = new URLSearchParams({ date, roomId });
      return requestJson<{
        date: string;
        timezone: string;
        bookings: PublicBookingDto[];
      }>(`/api/bookings?${qs.toString()}`);
    },
    mine: (scope: "upcoming" | "history") =>
      requestJson<{ bookings: MyBookingDto[] }>(
        `/api/bookings/me?scope=${scope}`,
      ),
    create: (input: {
      roomId: string;
      date: string;
      startTime: string;
      endTime: string;
      title: string;
      purpose: string;
    }) =>
      requestJson<{ booking: PublicBookingDto }>("/api/bookings", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    cancel: (id: string) =>
      requestJson<{ booking: MyBookingDto }>(`/api/bookings/${id}/cancel`, {
        method: "POST",
      }),
    revoke: (id: string, reason: string) =>
      requestJson<{ booking: MyBookingDto }>(`/api/bookings/${id}/revoke`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      }),
  },
  admin: {
    listBookings: (filters: {
      date?: string;
      roomId?: string;
      status?: string;
    }) => {
      const qs = new URLSearchParams();
      if (filters.date) qs.set("date", filters.date);
      if (filters.roomId && filters.roomId !== "all") {
        qs.set("roomId", filters.roomId);
      }
      if (filters.status && filters.status !== "all") {
        qs.set("status", filters.status);
      }
      const query = qs.toString();
      return requestJson<{ bookings: AdminBookingDto[] }>(
        `/api/admin/bookings${query ? `?${query}` : ""}`,
      );
    },
  },
};

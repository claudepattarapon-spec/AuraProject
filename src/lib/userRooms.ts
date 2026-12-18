import { SUPABASE_URL, supabaseHeaders } from "./supabase";

export type UserRoomRow = {
  id: string;
  user_email: string;
  room_key: string;
  room_name: string;
  device_name: string | null;
  ir_on_code: string | null;
  ir_off_code: string | null;
  updated_at: string | null;
};

const TABLE = "aura_user_rooms";
export const DEVICE_ROOM_KEY = "__device__";
const DELETED_ROOM_NAME = "__deleted__";
const DELETED_KEY_PREFIX = "deleted:";

const normalizeEmail = (value: string) => value.trim().toLowerCase();

function isDeletedUserRoom(row: UserRoomRow): boolean {
  return (
    row.room_name === DELETED_ROOM_NAME ||
    row.room_key.startsWith(DELETED_KEY_PREFIX)
  );
}

/** Rows that should appear as room cards (not the hidden device/IR row). */
export function isVisibleRoomRow(row: UserRoomRow): boolean {
  return !isDeletedUserRoom(row) && !row.room_key.startsWith("__");
}

async function request(query: string, init?: RequestInit): Promise<Response> {
  return fetch(`${SUPABASE_URL}/rest/v1/${TABLE}?${query}`, {
    ...init,
    headers: { ...supabaseHeaders, ...(init?.headers ?? {}) },
  });
}

export async function fetchUserRooms(email: string): Promise<UserRoomRow[]> {
  const response = await request(
    `user_email=eq.${encodeURIComponent(normalizeEmail(email))}&select=*`,
  );
  if (!response.ok) {
    throw new Error(`โหลดข้อมูลห้องของผู้ใช้ไม่สำเร็จ (${response.status})`);
  }
  const rows = (await response.json()) as UserRoomRow[];
  return rows.filter((row) => !isDeletedUserRoom(row));
}

async function findUserRoom(
  email: string,
  roomKey: string,
): Promise<UserRoomRow | null> {
  const response = await request(
    `user_email=eq.${encodeURIComponent(normalizeEmail(email))}` +
      `&room_key=eq.${encodeURIComponent(roomKey)}&select=*&limit=10`,
  );
  if (!response.ok) {
    throw new Error(`อ่านข้อมูลห้องของผู้ใช้ไม่สำเร็จ (${response.status})`);
  }
  const rows = (await response.json()) as UserRoomRow[];
  return rows.find((row) => !isDeletedUserRoom(row)) ?? null;
}

async function insertRoom(body: {
  user_email: string;
  room_key: string;
  room_name: string;
  ir_on_code?: string;
  ir_off_code?: string;
}): Promise<UserRoomRow> {
  const response = await request("select=*", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`บันทึกข้อมูลห้องไม่สำเร็จ (${response.status})`);
  }
  const rows = (await response.json()) as UserRoomRow[];
  if (!rows[0]) throw new Error("บันทึกข้อมูลห้องแล้วแต่ไม่ได้รับข้อมูลกลับมา");
  return rows[0];
}

async function patchRoom(
  id: string,
  patch: Partial<
    Pick<
      UserRoomRow,
      "room_key" | "room_name" | "ir_on_code" | "ir_off_code" | "device_name"
    >
  >,
): Promise<UserRoomRow> {
  const response = await request(`id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify(patch),
  });
  if (!response.ok) {
    throw new Error(`อัปเดตข้อมูลห้องไม่สำเร็จ (${response.status})`);
  }
  const rows = (await response.json()) as UserRoomRow[];
  if (!rows[0]) throw new Error("ไม่พบข้อมูลห้องสำหรับอัปเดต");
  return rows[0];
}

export async function saveUserRoomName(
  email: string,
  roomKey: string,
  roomName: string,
): Promise<UserRoomRow> {
  const normalizedEmail = normalizeEmail(email);
  const name = roomName.trim();
  const existing = await findUserRoom(normalizedEmail, roomKey);
  if (existing) {
    return patchRoom(existing.id, { room_name: name });
  }
  return insertRoom({
    user_email: normalizedEmail,
    room_key: roomKey,
    room_name: name,
  });
}

export async function saveUserRoomCodes(
  email: string,
  roomKey: string,
  roomName: string,
  irOnCode: string,
  irOffCode: string,
): Promise<UserRoomRow> {
  const normalizedEmail = normalizeEmail(email);
  const existing = await findUserRoom(normalizedEmail, roomKey);
  if (existing) {
    return patchRoom(existing.id, {
      ir_on_code: irOnCode,
      ir_off_code: irOffCode,
    });
  }
  return insertRoom({
    user_email: normalizedEmail,
    room_key: roomKey,
    room_name: roomName.trim() || "Room 1",
    ir_on_code: irOnCode,
    ir_off_code: irOffCode,
  });
}

/** The single IR receiver belongs to Room 1; fall back to the first saved row. */
export function pickPrimaryRoomCodes(rows: UserRoomRow[]): {
  row: UserRoomRow | null;
  irOn: string;
  irOff: string;
} {
  const visible = rows.filter((row) => !isDeletedUserRoom(row));
  const hasCodes = (row: UserRoomRow) =>
    Boolean(row.ir_on_code?.trim() || row.ir_off_code?.trim());
  const primary =
    visible.find((row) => row.room_key === DEVICE_ROOM_KEY && hasCodes(row)) ??
    visible.find((row) => row.room_key === "room-1" && hasCodes(row)) ??
    visible.find(hasCodes) ??
    visible.find((row) => row.room_key === DEVICE_ROOM_KEY) ??
    visible[0] ??
    null;
  return {
    row: primary,
    irOn: primary?.ir_on_code?.trim() ?? "",
    irOff: primary?.ir_off_code?.trim() ?? "",
  };
}

export type DeleteUserRoomResult = "deleted" | "hidden";

/**
 * Deletes a room row for the signed-in account. If the anon key is not allowed
 * to DELETE by RLS, the row is moved to a tombstone key/name so it is ignored
 * on the next login instead of resurrecting the room card.
 */
export async function deleteUserRoom(
  email: string,
  roomKey: string,
): Promise<DeleteUserRoomResult> {
  const normalizedEmail = normalizeEmail(email);
  const existing = await findUserRoom(normalizedEmail, roomKey);
  if (!existing) return "deleted";

  // Keep the board's learned IR codes even when the room that held them is
  // removed; the hidden device row is never rendered as a room card.
  if (
    existing.room_key !== DEVICE_ROOM_KEY &&
    (existing.ir_on_code || existing.ir_off_code)
  ) {
    try {
      await saveUserRoomCodes(
        normalizedEmail,
        DEVICE_ROOM_KEY,
        "Aura Device",
        existing.ir_on_code ?? "",
        existing.ir_off_code ?? "",
      );
    } catch {
      /* the room deletion should still be attempted */
    }
  }

  const response = await request(`id=eq.${encodeURIComponent(existing.id)}`, {
    method: "DELETE",
    headers: { Prefer: "return=representation" },
  });

  if (response.ok) {
    const rows = (await response.json().catch(() => [])) as UserRoomRow[];
    if (Array.isArray(rows) && rows.length > 0) return "deleted";
    const stillThere = await findUserRoom(normalizedEmail, roomKey);
    if (!stillThere) return "deleted";
  }

  const tombstone = `${DELETED_KEY_PREFIX}${existing.room_key}:${Date.now()}:${Math.random()
    .toString(36)
    .slice(2, 6)}`.slice(0, 180);
  await patchRoom(existing.id, {
    room_key: tombstone,
    room_name: DELETED_ROOM_NAME,
    ir_on_code: "",
    ir_off_code: "",
  });
  return "hidden";
}

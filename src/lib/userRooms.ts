import { supabase } from "./supabase";

export type UserRoomRow = {
  id: string;
  user_id: string;
  room_key: string;
  room_name: string;
  device_name: string | null;
  ir_on_code: string | null;
  ir_off_code: string | null;
  updated_at: string | null;
};

const TABLE = "user_rooms";
export const DEVICE_ROOM_KEY = "__device__";

/** Rows that should appear as room cards (not the hidden device/IR row). */
export function isVisibleRoomRow(row: UserRoomRow): boolean {
  return !row.room_key.startsWith("__");
}

// RLS limits every query to the signed-in user, so the email arguments below are
// kept only so existing callers do not change; ownership comes from the session.
async function currentUserId(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error("กรุณาล็อคอินก่อน");
  return id;
}

export async function fetchUserRooms(_email: string): Promise<UserRoomRow[]> {
  const { data, error } = await supabase.from(TABLE).select("*");
  if (error) throw new Error(`โหลดข้อมูลห้องของผู้ใช้ไม่สำเร็จ (${error.message})`);
  return (data ?? []) as UserRoomRow[];
}

async function findUserRoom(roomKey: string): Promise<UserRoomRow | null> {
  const { data, error } = await supabase
    .from(TABLE)
    .select("*")
    .eq("room_key", roomKey)
    .limit(1);
  if (error) throw new Error(`อ่านข้อมูลห้องของผู้ใช้ไม่สำเร็จ (${error.message})`);
  return ((data ?? [])[0] as UserRoomRow | undefined) ?? null;
}

async function patchRoom(
  id: string,
  patch: Partial<Pick<UserRoomRow, "room_name" | "ir_on_code" | "ir_off_code" | "device_name">>,
): Promise<UserRoomRow> {
  const { data, error } = await supabase
    .from(TABLE)
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw new Error(`อัปเดตข้อมูลห้องไม่สำเร็จ (${error.message})`);
  return data as UserRoomRow;
}

async function insertRoom(body: {
  room_key: string;
  room_name: string;
  ir_on_code?: string;
  ir_off_code?: string;
}): Promise<UserRoomRow> {
  const user_id = await currentUserId();
  const { data, error } = await supabase
    .from(TABLE)
    .insert({ ...body, user_id })
    .select("*")
    .single();
  if (error) throw new Error(`บันทึกข้อมูลห้องไม่สำเร็จ (${error.message})`);
  return data as UserRoomRow;
}

export async function saveUserRoomName(
  _email: string,
  roomKey: string,
  roomName: string,
): Promise<UserRoomRow> {
  const name = roomName.trim();
  const existing = await findUserRoom(roomKey);
  if (existing) return patchRoom(existing.id, { room_name: name });
  return insertRoom({ room_key: roomKey, room_name: name });
}

export async function saveUserRoomCodes(
  _email: string,
  roomKey: string,
  roomName: string,
  irOnCode: string,
  irOffCode: string,
): Promise<UserRoomRow> {
  const existing = await findUserRoom(roomKey);
  if (existing) {
    return patchRoom(existing.id, { ir_on_code: irOnCode, ir_off_code: irOffCode });
  }
  return insertRoom({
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
  const hasCodes = (row: UserRoomRow) =>
    Boolean(row.ir_on_code?.trim() || row.ir_off_code?.trim());
  const primary =
    rows.find((row) => row.room_key === DEVICE_ROOM_KEY && hasCodes(row)) ??
    rows.find((row) => row.room_key === "room-1" && hasCodes(row)) ??
    rows.find(hasCodes) ??
    rows.find((row) => row.room_key === DEVICE_ROOM_KEY) ??
    rows[0] ??
    null;
  return {
    row: primary,
    irOn: primary?.ir_on_code?.trim() ?? "",
    irOff: primary?.ir_off_code?.trim() ?? "",
  };
}

export type DeleteUserRoomResult = "deleted" | "hidden";

export async function deleteUserRoom(
  email: string,
  roomKey: string,
): Promise<DeleteUserRoomResult> {
  const existing = await findUserRoom(roomKey);
  if (!existing) return "deleted";

  // Keep the board's learned IR codes even when the room that held them is
  // removed; the hidden device row is never rendered as a room card.
  if (
    existing.room_key !== DEVICE_ROOM_KEY &&
    (existing.ir_on_code || existing.ir_off_code)
  ) {
    try {
      await saveUserRoomCodes(
        email,
        DEVICE_ROOM_KEY,
        "Aura Device",
        existing.ir_on_code ?? "",
        existing.ir_off_code ?? "",
      );
    } catch {
      /* the room deletion should still be attempted */
    }
  }

  const { error } = await supabase.from(TABLE).delete().eq("id", existing.id);
  if (error) throw new Error(`ลบห้องไม่สำเร็จ (${error.message})`);
  return "deleted";
}

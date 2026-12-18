export const SUPABASE_URL = "https://twzcenaphivnxqxivmvl.supabase.co";
export const SUPABASE_KEY = "sb_publishable_E5Ayu68ulGKy_-slGRIX5w_dGQ280oi";
const TABLE = "aura_device";
const ROW_ID = 1;

export type LearnMode = "on" | "off" | "none";

export type AuraDeviceRow = {
  id: number;
  online: boolean;
  last_command: string | null;
  learn_mode: LearnMode | null;
  fan_on: boolean;
  fan_trigger: boolean;
  presence_detected?: boolean | null;
  captured_ir_on?: string | null;
  captured_ir_off?: string | null;
  sync_ir_trigger?: boolean;
  updated_at: string | null;
};

export const HEARTBEAT_TIMEOUT_MS = 8000;

export function isBoardOnline(
  row: Pick<AuraDeviceRow, "online" | "updated_at"> | null | undefined,
  now = Date.now(),
): boolean {
  if (!row?.online || !row.updated_at) return false;
  const updatedAt = Date.parse(row.updated_at);
  if (Number.isNaN(updatedAt)) return false;
  return now - updatedAt <= HEARTBEAT_TIMEOUT_MS;
}

export const supabaseHeaders = {
  apikey: SUPABASE_KEY,
  Authorization: `Bearer ${SUPABASE_KEY}`,
  "Content-Type": "application/json",
};

export async function fetchDeviceRow(signal?: AbortSignal): Promise<AuraDeviceRow> {
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/${TABLE}?id=eq.${ROW_ID}&select=*`,
    { headers: supabaseHeaders, signal },
  );
  if (!response.ok) {
    throw new Error(`อ่านข้อมูลอุปกรณ์ไม่สำเร็จ (${response.status})`);
  }
  const rows = (await response.json()) as AuraDeviceRow[];
  const row = rows[0];
  if (!row) throw new Error("ไม่พบข้อมูลอุปกรณ์ในระบบ");
  return row;
}

export async function updateDeviceRow(
  patch: Partial<
    Pick<
      AuraDeviceRow,
      | "learn_mode"
      | "fan_on"
      | "fan_trigger"
      | "online"
      | "captured_ir_on"
      | "captured_ir_off"
      | "sync_ir_trigger"
    >
  >,
): Promise<AuraDeviceRow> {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${TABLE}?id=eq.${ROW_ID}`, {
    method: "PATCH",
    headers: { ...supabaseHeaders, Prefer: "return=representation" },
    body: JSON.stringify(patch),
  });
  if (!response.ok) {
    let message = `ส่งคำสั่งไม่สำเร็จ (${response.status})`;
    try {
      const body = (await response.json()) as { message?: string };
      if (body?.message) message = body.message;
    } catch {
      /* keep the status message */
    }
    throw new Error(message);
  }
  const rows = (await response.json()) as AuraDeviceRow[];
  if (!rows[0]) throw new Error("ส่งคำสั่งแล้วแต่ไม่ได้รับข้อมูลกลับมา");
  return rows[0];
}

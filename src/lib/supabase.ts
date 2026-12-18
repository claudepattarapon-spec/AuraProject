import { createClient } from "@supabase/supabase-js";

export const SUPABASE_URL = "https://twzcenaphivnxqxivmvl.supabase.co";
export const SUPABASE_KEY = "sb_publishable_E5Ayu68ulGKy_-slGRIX5w_dGQ280oi";

/**
 * Supabase client with a real Auth session (PKCE). Every request after login
 * carries the user's JWT, so Row Level Security decides what each user sees.
 */
export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    flowType: "pkce",
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export type LearnMode = "on" | "off" | "none";

export type AuraDeviceRow = {
  id: string;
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

export class NotSignedInError extends Error {
  constructor() {
    super("กรุณาล็อคอินก่อนเชื่อมต่อผ่านคลาวด์");
    this.name = "NotSignedInError";
  }
}

export class NoDeviceError extends Error {
  constructor() {
    super("ยังไม่ได้ผูกบอร์ดกับบัญชีนี้ — กรอกรหัสจับคู่เพื่อผูกบอร์ด");
    this.name = "NoDeviceError";
  }
}

// Columns the web app may read (secret_hash / claim_code are never exposed).
const DEVICE_COLUMNS =
  "id,online,last_command,learn_mode,fan_on,fan_trigger,presence_detected," +
  "captured_ir_on,captured_ir_off,sync_ir_trigger,updated_at";

let deviceId: string | null = null;

async function requireSession() {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new NotSignedInError();
}

export async function fetchDeviceRow(signal?: AbortSignal): Promise<AuraDeviceRow> {
  await requireSession();
  let query = supabase.from("devices").select(DEVICE_COLUMNS).limit(1);
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query;
  if (error) throw new Error(`อ่านข้อมูลอุปกรณ์ไม่สำเร็จ (${error.message})`);
  let row = (data as unknown as AuraDeviceRow[] | null)?.[0];
  if (!row) {
    // ผูกบอร์ดให้อัตโนมัติถ้าอีเมลที่ล็อคอินตรงกับ owner_email ของบอร์ด
    const { data: claimed } = await supabase.rpc("claim_my_device");
    if (claimed) {
      const retry = await supabase.from("devices").select(DEVICE_COLUMNS).limit(1);
      row = (retry.data as unknown as AuraDeviceRow[] | null)?.[0];
    }
  }
  if (!row) throw new NoDeviceError();
  deviceId = row.id;
  return row;
}

export async function updateDeviceRow(
  patch: Partial<
    Pick<
      AuraDeviceRow,
      | "learn_mode"
      | "fan_on"
      | "fan_trigger"
      | "captured_ir_on"
      | "captured_ir_off"
      | "sync_ir_trigger"
    >
  >,
): Promise<AuraDeviceRow> {
  await requireSession();
  if (!deviceId) await fetchDeviceRow();
  const { data, error } = await supabase
    .from("devices")
    .update(patch)
    .eq("id", deviceId!)
    .select(DEVICE_COLUMNS)
    .single();
  if (error) throw new Error(`ส่งคำสั่งไม่สำเร็จ (${error.message})`);
  return data as unknown as AuraDeviceRow;
}

/** ผูกบอร์ดกับบัญชีที่ล็อคอินอยู่ด้วยรหัสจับคู่ (claim_code) */
export async function claimDevice(code: string): Promise<string> {
  await requireSession();
  const { data, error } = await supabase.rpc("claim_device", {
    p_code: code.trim().toLowerCase(),
  });
  if (error) throw new Error("รหัสจับคู่ไม่ถูกต้อง หรือถูกใช้ไปแล้ว");
  deviceId = String(data);
  return deviceId;
}

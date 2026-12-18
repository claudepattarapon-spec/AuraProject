import { SUPABASE_KEY, SUPABASE_URL, supabaseHeaders } from "./supabase";

export type AuthProvider = "email" | "google";

export type AuraUserRow = {
  id: string;
  email: string;
  phone: string;
  password: string;
  auth_provider: string | null;
  created_at: string;
};

export type AuthUser = {
  id: string;
  email: string;
  provider: AuthProvider;
};

const USERS_TABLE = "aura_users";
const GOOGLE_PENDING_KEY = "aura.oauth.pending";

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

/** Keep phone comparisons stable: 081-234-5678, +66 81 234 5678 and 0812345678 match. */
export function normalizePhone(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (digits.startsWith("66") && digits.length >= 11) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

export function isValidPhone(value: string): boolean {
  const digits = normalizePhone(value);
  return digits.length >= 9 && digits.length <= 15;
}

export function authErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

async function digestPassword(password: string): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error("เบราว์เซอร์นี้ไม่รองรับการรักษาความปลอดภัยของรหัสผ่าน");
  }
  const bytes = new TextEncoder().encode(password);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function hashPassword(password: string): Promise<string> {
  return `sha256$${await digestPassword(password)}`;
}

async function passwordMatches(stored: string, input: string): Promise<boolean> {
  if (stored.startsWith("sha256$")) {
    return stored === (await hashPassword(input));
  }
  // Supports older rows that may have been created with a plain-text value.
  return stored === input;
}

async function userRequest(
  query: string,
  init?: RequestInit,
): Promise<Response> {
  return fetch(`${SUPABASE_URL}/rest/v1/${USERS_TABLE}?${query}`, {
    ...init,
    headers: { ...supabaseHeaders, ...(init?.headers ?? {}) },
  });
}

export async function findUserByEmail(email: string): Promise<AuraUserRow | null> {
  const normalized = normalizeEmail(email);
  const response = await userRequest(
    `email=eq.${encodeURIComponent(normalized)}&select=*&limit=1`,
  );
  if (!response.ok) {
    throw new Error(`เชื่อมต่อฐานข้อมูลผู้ใช้ไม่สำเร็จ (${response.status})`);
  }
  const rows = (await response.json()) as AuraUserRow[];
  return rows[0] ?? null;
}

export async function findUserByEmailAndPhone(
  email: string,
  phone: string,
): Promise<AuraUserRow | null> {
  const normalizedEmail = normalizeEmail(email);
  const normalizedPhone = normalizePhone(phone);
  const response = await userRequest(
    `email=eq.${encodeURIComponent(normalizedEmail)}&phone=eq.${encodeURIComponent(
      normalizedPhone,
    )}&select=*&limit=1`,
  );
  if (!response.ok) {
    throw new Error(`เชื่อมต่อฐานข้อมูลผู้ใช้ไม่สำเร็จ (${response.status})`);
  }
  const rows = (await response.json()) as AuraUserRow[];
  return rows[0] ?? null;
}

async function insertUser(row: {
  email: string;
  phone: string;
  password: string;
  provider: AuthProvider;
}): Promise<AuraUserRow> {
  const response = await userRequest("select=*", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({
      email: row.email,
      phone: row.phone,
      password: row.password,
      auth_provider: row.provider,
    }),
  });
  if (!response.ok) {
    throw new Error(`บันทึกบัญชีไม่สำเร็จ (${response.status})`);
  }
  const rows = (await response.json()) as AuraUserRow[];
  if (!rows[0]) throw new Error("บันทึกบัญชีแล้วแต่ไม่ได้รับข้อมูลกลับมา");
  return rows[0];
}

export async function registerUser(input: {
  email: string;
  phone: string;
  password: string;
}): Promise<AuthUser> {
  const email = normalizeEmail(input.email);
  const phone = normalizePhone(input.phone);
  const existing = await findUserByEmail(email);
  if (existing) {
    throw new Error("อีเมลนี้มีบัญชีอยู่แล้ว กรุณาล็อคอิน");
  }
  const row = await insertUser({
    email,
    phone,
    password: await hashPassword(input.password),
    provider: "email",
  });
  return { id: row.id, email: row.email, provider: "email" };
}

export async function loginWithPassword(
  emailInput: string,
  password: string,
): Promise<AuthUser> {
  const email = normalizeEmail(emailInput);
  const row = await findUserByEmail(email);
  if (!row) {
    throw new Error("ไม่พบบัญชีนี้ กรุณาสมัครสมาชิกก่อน");
  }
  if (!row.password) {
    throw new Error("บัญชีนี้ใช้ล็อคอินด้วย Google");
  }
  if (!(await passwordMatches(row.password, password))) {
    throw new Error("รหัสผ่านไม่ถูกต้อง");
  }
  return {
    id: row.id,
    email: row.email,
    provider: row.auth_provider === "google" ? "google" : "email",
  };
}

export async function verifyPasswordResetIdentity(
  emailInput: string,
  phoneInput: string,
): Promise<AuraUserRow> {
  const row = await findUserByEmailAndPhone(emailInput, phoneInput);
  if (!row) {
    throw new Error("อีเมลหรือเบอร์โทรศัพท์ไม่ถูกต้อง");
  }
  return row;
}

export async function saveNewPassword(
  userId: string,
  newPassword: string,
): Promise<void> {
  const response = await userRequest(`id=eq.${encodeURIComponent(userId)}`, {
    method: "PATCH",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ password: await hashPassword(newPassword) }),
  });
  if (!response.ok) {
    throw new Error(`บันทึกรหัสผ่านใหม่ไม่สำเร็จ (${response.status})`);
  }
  const rows = (await response.json()) as AuraUserRow[];
  if (!rows[0]) throw new Error("ไม่พบบัญชีสำหรับบันทึกรหัสผ่านใหม่");
}

async function ensureGoogleUser(email: string): Promise<AuraUserRow> {
  const existing = await findUserByEmail(email);
  if (existing) return existing;
  return insertUser({
    email,
    phone: "",
    password: "",
    provider: "google",
  });
}

export async function isGoogleProviderEnabled(): Promise<boolean> {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
    headers: { apikey: SUPABASE_KEY },
  });
  if (!response.ok) {
    throw new Error(`ตรวจสอบการตั้งค่า Google ไม่สำเร็จ (${response.status})`);
  }
  const settings = (await response.json()) as {
    external?: { google?: boolean };
  };
  return Boolean(settings.external?.google);
}

export async function startGoogleOAuth(): Promise<void> {
  const enabled = await isGoogleProviderEnabled();
  if (!enabled) {
    throw new Error(
      "Google ยังไม่เปิดใช้งานใน Supabase — เปิด Google provider ใน Authentication → Providers ก่อน",
    );
  }
  try {
    window.sessionStorage.setItem(GOOGLE_PENDING_KEY, "1");
  } catch {
    /* session storage can be unavailable; the hash still returns the login */
  }
  const redirectTo =
    window.location.origin + import.meta.env.BASE_URL.replace(/\/$/, "");
  const authorizeUrl =
    `${SUPABASE_URL}/auth/v1/authorize?provider=google&flow_type=implicit` +
    `&redirect_to=${encodeURIComponent(redirectTo)}`;
  window.location.assign(authorizeUrl);
}

function clearGoogleRedirect(): void {
  try {
    window.sessionStorage.removeItem(GOOGLE_PENDING_KEY);
  } catch {
    /* ignore */
  }
  if (window.location.hash) {
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${window.location.search}`,
    );
  }
}

let googleResult: Promise<AuthUser | null> | null = null;

async function consumeGoogleRedirect(): Promise<AuthUser | null> {
  if (typeof window === "undefined") return null;

  const rawHash = window.location.hash.replace(/^#/, "");
  let pending = false;
  try {
    pending = window.sessionStorage.getItem(GOOGLE_PENDING_KEY) === "1";
  } catch {
    pending = false;
  }
  if (!rawHash && !pending) return null;

  const params = new URLSearchParams(rawHash);
  const oauthError = params.get("error_description") || params.get("error");
  if (oauthError) {
    clearGoogleRedirect();
    throw new Error(`ล็อคอินด้วย Google ไม่สำเร็จ: ${oauthError}`);
  }

  const accessToken = params.get("access_token");
  if (!accessToken) {
    clearGoogleRedirect();
    if (pending) {
      throw new Error("ไม่ได้รับข้อมูลการล็อคอินจาก Google กรุณาลองอีกครั้ง");
    }
    return null;
  }

  try {
    const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${accessToken}`,
      },
    });
    if (!response.ok) {
      throw new Error(`ยืนยันบัญชี Google ไม่สำเร็จ (${response.status})`);
    }
    const user = (await response.json()) as {
      email?: string;
      email_confirmed_at?: string;
    };
    const email = normalizeEmail(user.email ?? "");
    if (!EMAIL_PATTERN.test(email)) {
      throw new Error("บัญชี Google ไม่มีอีเมลที่ใช้งานได้");
    }
    const row = await ensureGoogleUser(email);
    clearGoogleRedirect();
    return { id: row.id, email: row.email, provider: "google" };
  } catch (error) {
    clearGoogleRedirect();
    throw error;
  }
}

/** Consume a Google OAuth redirect exactly once, even under React StrictMode. */
export function completeGoogleOAuth(): Promise<AuthUser | null> {
  if (!googleResult) {
    googleResult = consumeGoogleRedirect();
  }
  return googleResult;
}

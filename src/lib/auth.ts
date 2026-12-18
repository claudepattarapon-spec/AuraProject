import { supabase } from "./supabase";

export type AuthProvider = "email" | "google";

export type AuthUser = {
  id: string;
  email: string;
  provider: AuthProvider;
};

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function authErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof Error) || !error.message) return fallback;
  const message = error.message;
  if (/invalid login credentials/i.test(message)) return "อีเมลหรือรหัสผ่านไม่ถูกต้อง";
  if (/email not confirmed/i.test(message)) return "ยังไม่ได้ยืนยันอีเมล — เปิดลิงก์ในอีเมลที่ส่งให้";
  if (/already registered|already been registered/i.test(message)) return "อีเมลนี้สมัครสมาชิกแล้ว";
  if (/rate limit|too many/i.test(message)) return "ลองบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่";
  if (/provider is not enabled|unsupported provider/i.test(message)) {
    return "Google ยังไม่เปิดใช้งานใน Supabase — เปิดที่ Authentication → Providers";
  }
  return message;
}

function appUrl(): string {
  return window.location.origin + import.meta.env.BASE_URL.replace(/\/$/, "");
}

export async function loginWithPassword(email: string, password: string): Promise<AuthUser> {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: normalizeEmail(email),
    password,
  });
  if (error) throw error;
  return { id: data.user.id, email: data.user.email ?? email, provider: "email" };
}

export type RegisterResult = AuthUser & { needsConfirmation: boolean };

export async function registerUser(input: {
  email: string;
  password: string;
}): Promise<RegisterResult> {
  const { data, error } = await supabase.auth.signUp({
    email: normalizeEmail(input.email),
    password: input.password,
    options: { emailRedirectTo: appUrl() },
  });
  if (error) throw error;
  if (!data.user) throw new Error("สมัครสมาชิกไม่สำเร็จ");
  // อีเมลที่สมัครแล้วจะได้ user ที่ identities ว่าง (ป้องกันการเดาอีเมล)
  if (data.user.identities && data.user.identities.length === 0) {
    throw new Error("อีเมลนี้สมัครสมาชิกแล้ว");
  }
  return {
    id: data.user.id,
    email: data.user.email ?? input.email,
    provider: "email",
    needsConfirmation: !data.session,
  };
}

/** ส่งลิงก์รีเซ็ตรหัสผ่านไปที่อีเมล */
export async function requestPasswordReset(email: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(normalizeEmail(email), {
    redirectTo: appUrl(),
  });
  if (error) throw error;
}

/** ตั้งรหัสผ่านใหม่ (ใช้หลังเปิดลิงก์รีเซ็ตในอีเมล) */
export async function updatePassword(password: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}

export async function startGoogleOAuth(): Promise<void> {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: appUrl() },
  });
  if (error) throw error;
}

export async function logout(): Promise<void> {
  await supabase.auth.signOut();
}

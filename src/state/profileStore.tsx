import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import type { AuthProvider } from "../lib/auth";

export type NotificationSettings = {
  lineEnabled: boolean;
  lineToken: string;
  notifyAutoOff: boolean;
  notifyNoOccupancy: boolean;
  notifyDaily: boolean;
};

type ProfileState = {
  settings: NotificationSettings;
};

export type OAuthEvent = {
  kind: "success" | "error";
  message: string;
};

const STORAGE_KEY = "aura.profile.v2";
const LEGACY_STORAGE_KEY = "aura.profile.v1";

const DEFAULT_SETTINGS: NotificationSettings = {
  lineEnabled: false,
  lineToken: "",
  notifyAutoOff: true,
  notifyNoOccupancy: true,
  notifyDaily: false,
};

function readSettings(value: unknown): NotificationSettings {
  const saved =
    value && typeof value === "object"
      ? (value as Partial<NotificationSettings>)
      : {};
  return {
    lineEnabled: Boolean(saved.lineEnabled),
    lineToken: typeof saved.lineToken === "string" ? saved.lineToken : "",
    notifyAutoOff:
      typeof saved.notifyAutoOff === "boolean" ? saved.notifyAutoOff : true,
    notifyNoOccupancy:
      typeof saved.notifyNoOccupancy === "boolean"
        ? saved.notifyNoOccupancy
        : true,
    notifyDaily: Boolean(saved.notifyDaily),
  };
}

function readPersisted(): ProfileState {
  const fallback: ProfileState = { settings: DEFAULT_SETTINGS };
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw) as { settings?: unknown };
      return { settings: readSettings(saved.settings) };
    }
    const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacy) {
      const saved = JSON.parse(legacy) as { settings?: unknown };
      return { settings: readSettings(saved.settings) };
    }
  } catch {
    /* fall through to defaults */
  }
  return fallback;
}

function providerOf(session: Session | null): AuthProvider | null {
  if (!session) return null;
  return session.user.app_metadata?.provider === "google" ? "google" : "email";
}

type ProfileContextValue = {
  email: string | null;
  provider: AuthProvider | null;
  signedInAt: number | null;
  settings: NotificationSettings;
  oauthEvent: OAuthEvent | null;
  /** อ่านสถานะล็อคอินจากเครื่องเสร็จแล้ว (กันหน้าล็อคอินกะพริบ) */
  authReady: boolean;
  /** true หลังเปิดลิงก์รีเซ็ตรหัสผ่านจากอีเมล */
  recovering: boolean;
  finishRecovery: () => void;
  signOut: () => void;
  dismissOAuthEvent: () => void;
  updateSettings: (patch: Partial<NotificationSettings>) => void;
};

const ProfileContext = createContext<ProfileContextValue | null>(null);

// Guards against React StrictMode mounting the OAuth effect twice.
let oauthOutcomeHandled = false;

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ProfileState>(readPersisted);
  const [session, setSession] = useState<Session | null>(null);
  const [recovering, setRecovering] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [oauthEvent, setOauthEvent] = useState<OAuthEvent | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* storage can be unavailable; state still works in memory */
    }
  }, [state]);

  useEffect(() => {
    // กลับมาจาก Google: Supabase แลก code เป็น session ให้เอง (PKCE)
    const params = new URLSearchParams(window.location.search);
    const returningFromOAuth = params.has("code");
    const oauthError = params.get("error_description");
    if (oauthError && !oauthOutcomeHandled) {
      oauthOutcomeHandled = true;
      setOauthEvent({ kind: "error", message: oauthError });
    }

    supabase.auth
      .getSession()
      .then(({ data }) => setSession(data.session))
      .finally(() => setAuthReady(true));
    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (event === "PASSWORD_RECOVERY") setRecovering(true);
      if (
        event === "SIGNED_IN" &&
        returningFromOAuth &&
        !oauthOutcomeHandled &&
        next
      ) {
        oauthOutcomeHandled = true;
        setOauthEvent({
          kind: "success",
          message: `ล็อคอินด้วย Google สำเร็จ (${next.user.email ?? ""})`,
        });
      }
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const signOut = useCallback(() => {
    void supabase.auth.signOut();
  }, []);

  const finishRecovery = useCallback(() => setRecovering(false), []);

  const dismissOAuthEvent = useCallback(() => setOauthEvent(null), []);

  const updateSettings = useCallback((patch: Partial<NotificationSettings>) => {
    setState((current) => ({
      ...current,
      settings: { ...current.settings, ...patch },
    }));
  }, []);

  const value = useMemo<ProfileContextValue>(
    () => ({
      email: session?.user.email ?? null,
      provider: providerOf(session),
      signedInAt: session?.user.last_sign_in_at
        ? Date.parse(session.user.last_sign_in_at)
        : null,
      settings: state.settings,
      oauthEvent,
      authReady,
      recovering,
      finishRecovery,
      signOut,
      dismissOAuthEvent,
      updateSettings,
    }),
    [
      state,
      session,
      oauthEvent,
      authReady,
      recovering,
      finishRecovery,
      signOut,
      dismissOAuthEvent,
      updateSettings,
    ],
  );

  return (
    <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>
  );
}

export function useProfile() {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error("useProfile must be used inside ProfileProvider");
  return ctx;
}

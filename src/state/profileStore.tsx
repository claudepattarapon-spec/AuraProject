import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { completeGoogleOAuth, type AuthProvider } from "../lib/auth";

export type NotificationSettings = {
  lineEnabled: boolean;
  lineToken: string;
  notifyAutoOff: boolean;
  notifyNoOccupancy: boolean;
  notifyDaily: boolean;
};

type ProfileState = {
  email: string | null;
  provider: AuthProvider | null;
  signedInAt: number | null;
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
  const fallback: ProfileState = {
    email: null,
    provider: null,
    signedInAt: null,
    settings: DEFAULT_SETTINGS,
  };
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      // The old profile login was only local. Keep notification preferences,
      // but never treat that fake login as a real account session.
      const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacy) {
        const saved = JSON.parse(legacy) as { settings?: unknown };
        return { ...fallback, settings: readSettings(saved.settings) };
      }
      return fallback;
    }
    const saved = JSON.parse(raw) as Partial<ProfileState>;
    const email =
      typeof saved.email === "string" && saved.email ? saved.email : null;
    const provider: AuthProvider | null =
      email && saved.provider === "google"
        ? "google"
        : email
          ? "email"
          : null;
    return {
      email,
      provider,
      signedInAt:
        typeof saved.signedInAt === "number" ? saved.signedInAt : null,
      settings: readSettings(saved.settings),
    };
  } catch {
    return fallback;
  }
}

type ProfileContextValue = {
  email: string | null;
  provider: AuthProvider | null;
  signedInAt: number | null;
  settings: NotificationSettings;
  oauthEvent: OAuthEvent | null;
  signIn: (email: string, provider?: AuthProvider) => void;
  signOut: () => void;
  dismissOAuthEvent: () => void;
  updateSettings: (patch: Partial<NotificationSettings>) => void;
};

const ProfileContext = createContext<ProfileContextValue | null>(null);

// Guards against React StrictMode mounting the OAuth effect twice.
let oauthOutcomeHandled = false;

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ProfileState>(readPersisted);
  const [oauthEvent, setOauthEvent] = useState<OAuthEvent | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* storage can be unavailable; state still works in memory */
    }
  }, [state]);

  useEffect(() => {
    let active = true;
    completeGoogleOAuth()
      .then((user) => {
        if (!active || !user || oauthOutcomeHandled) return;
        oauthOutcomeHandled = true;
        setState((current) => ({
          ...current,
          email: user.email,
          provider: "google",
          signedInAt: Date.now(),
        }));
        setOauthEvent({
          kind: "success",
          message: `ล็อคอินด้วย Google สำเร็จ (${user.email})`,
        });
      })
      .catch((error: unknown) => {
        if (!active || oauthOutcomeHandled) return;
        oauthOutcomeHandled = true;
        setOauthEvent({
          kind: "error",
          message:
            error instanceof Error
              ? error.message
              : "ล็อคอินด้วย Google ไม่สำเร็จ",
        });
      });
    return () => {
      active = false;
    };
  }, []);

  const signIn = useCallback(
    (email: string, provider: AuthProvider = "email") => {
      setState((current) => ({
        ...current,
        email: email.trim().toLowerCase(),
        provider,
        signedInAt: Date.now(),
      }));
    },
    [],
  );

  const signOut = useCallback(() => {
    setState((current) => ({
      ...current,
      email: null,
      provider: null,
      signedInAt: null,
    }));
  }, []);

  const dismissOAuthEvent = useCallback(() => setOauthEvent(null), []);

  const updateSettings = useCallback((patch: Partial<NotificationSettings>) => {
    setState((current) => ({
      ...current,
      settings: { ...current.settings, ...patch },
    }));
  }, []);

  const value = useMemo<ProfileContextValue>(
    () => ({
      email: state.email,
      provider: state.provider,
      signedInAt: state.signedInAt,
      settings: state.settings,
      oauthEvent,
      signIn,
      signOut,
      dismissOAuthEvent,
      updateSettings,
    }),
    [
      state,
      oauthEvent,
      signIn,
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

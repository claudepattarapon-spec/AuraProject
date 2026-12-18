import Header from "../components/Header";
import BottomNav from "../components/BottomNav";
import AuthCard from "../components/AuthCard";
import AuraLogo from "../components/AuraLogo";
import {
  GoogleIcon,
  LockIcon,
} from "../components/Icons";
import { useToast } from "../components/Toast";
import { useProfile } from "../state/profileStore";
import { useTheme, type ThemeMode } from "../state/themeStore";
import { APP_RELEASE_ROUNDS, APP_VERSION } from "../lib/version";

const THEME_OPTIONS: { value: ThemeMode; label: string }[] = [
  { value: "light", label: "สว่าง" },
  { value: "dark", label: "มืด" },
  { value: "system", label: "ระบบ" },
];

const dateLabel = new Intl.DateTimeFormat("th-TH", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

export default function ProfilePage() {
  const {
    email,
    provider,
    signedInAt,
    signOut,
  } = useProfile();
  const { showToast } = useToast();
  const { mode: themeMode, resolved: resolvedTheme, setMode: setThemeMode } = useTheme();

  const handleSignOut = () => {
    signOut();
    showToast("ออกจากระบบแล้ว");
  };

  return (
    <div className="page">
      <div className="screen">
        <Header />

        <div className="band">
          <span>โปรไฟล์</span>
          <span className="band__meta">บัญชีและธีม</span>
        </div>

        <main className="page__body profile-body">
          {email ? (
            <section className="card auth-card" aria-label="บัญชีของฉัน">
              <div className="profile-head">
                <span className="profile-avatar" aria-hidden="true">
                  {email.charAt(0).toUpperCase()}
                </span>
                <span className="profile-id">
                  <h2>{email}</h2>
                  <span className="card__hint">
                    ล็อคอินเมื่อ{" "}
                    {dateLabel.format(new Date(signedInAt ?? Date.now()))}
                  </span>
                </span>
              </div>
              <div className="profile-meta">
                <span className="provider-pill">
                  {provider === "google" ? (
                    <GoogleIcon size={14} />
                  ) : (
                    <LockIcon size={13} />
                  )}
                  {provider === "google" ? "Google" : "อีเมล"}
                </span>
                <span className="badge badge--auto">ล็อคอินแล้ว</span>
              </div>
              <button
                type="button"
                className="btn btn--ghost btn--block"
                onClick={handleSignOut}
              >
                ออกจากระบบ
              </button>
            </section>
          ) : (
            <AuthCard />
          )}

          <section className="card theme-card" aria-label="ธีมของแอป">
            <div className="card__head">
              <div>
                <h2>ธีม</h2>
                <p className="card__hint">
                  ตอนนี้ใช้ธีม{resolvedTheme === "dark" ? "มืด" : "สว่าง"}
                </p>
              </div>
            </div>
            <div className="theme-options" role="radiogroup" aria-label="เลือกธีม">
              {THEME_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={themeMode === option.value}
                  className={`theme-option ${themeMode === option.value ? "is-active" : ""}`}
                  onClick={() => setThemeMode(option.value)}
                >
                  <span className={`theme-swatch theme-swatch--${option.value}`} aria-hidden="true" />
                  {option.label}
                </button>
              ))}
            </div>
          </section>

          <a className="made-by" href="#" onClick={(e) => e.preventDefault()} aria-label="Aura by Craftra Studio">
            <AuraLogo size={24} still />
            <span>Aura by</span>
            <img src={`${import.meta.env.BASE_URL}craftra-logo.png`} alt="" width={22} height={22} />
            <strong>Craftra Studio</strong>
          </a>

          <p className="app-footer">
            Aura · เวอร์ชัน {APP_VERSION} · {APP_RELEASE_ROUNDS} รอบการพัฒนา
          </p>
        </main>
      </div>

      <BottomNav />
    </div>
  );
}

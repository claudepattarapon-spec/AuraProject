import { useState } from "react";
import Header from "../components/Header";
import BottomNav from "../components/BottomNav";
import Toggle from "../components/Toggle";
import AuthCard from "../components/AuthCard";
import {
  BellIcon,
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

const TOKEN_PATTERN = /^[A-Za-z0-9]{20,}$/;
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
    settings,
    signOut,
    updateSettings,
  } = useProfile();
  const { showToast } = useToast();
  const { mode: themeMode, resolved: resolvedTheme, setMode: setThemeMode } = useTheme();

  const [tokenInput, setTokenInput] = useState(settings.lineToken);

  const active = Boolean(email) && settings.lineEnabled;
  const tokenSaved = Boolean(settings.lineToken);

  const handleSignOut = () => {
    signOut();
    showToast("ออกจากระบบแล้ว");
  };

  const handleToggle = () => {
    if (!email) {
      showToast("เข้าสู่ระบบก่อนเพื่อเปิดการแจ้งเตือน");
      return;
    }
    updateSettings({ lineEnabled: !settings.lineEnabled });
    showToast(
      settings.lineEnabled ? "ปิดการแจ้งเตือนแล้ว" : "เปิดการแจ้งเตือนแล้ว",
    );
  };

  const saveToken = () => {
    const token = tokenInput.trim();
    if (token && !TOKEN_PATTERN.test(token)) {
      showToast("โทเคนไม่ถูกต้อง กรุณาตรวจสอบแล้วลองอีกครั้ง");
      return;
    }
    updateSettings({ lineToken: token });
    showToast(token ? "บันทึกโทเคน LINE Notify แล้ว" : "ลบโทเคน LINE Notify แล้ว");
  };

  const testNotification = () => {
    showToast("ยังไม่เชื่อมต่อระบบแจ้งเตือน — ทดสอบได้เมื่อเชื่อมต่อแล้ว");
  };

  return (
    <div className="page">
      <div className="screen">
        <Header />

        <div className="band">
          <span>โปรไฟล์</span>
          <span className="band__meta">บัญชีและการแจ้งเตือน</span>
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

          <section className="card notify-card" aria-label="ตั้งค่าการแจ้งเตือน LINE Notify">
            <div className="card__head">
              <div>
                <h2>แจ้งเตือนผ่าน LINE Notify</h2>
                <p className="card__hint">รับข้อความเมื่อระบบสั่งปิดหรือไม่พบคนในห้อง</p>
              </div>
              <Toggle
                checked={active}
                onChange={handleToggle}
                label="เปิด-ปิดการแจ้งเตือนผ่าน LINE Notify"
              />
            </div>

            {!email ? (
              <p className="notify-lock">เข้าสู่ระบบก่อนเพื่อตั้งค่าการแจ้งเตือน</p>
            ) : !settings.lineEnabled ? (
              <p className="notify-lock">เปิดสวิตช์ด้านบนเพื่อตั้งค่าการแจ้งเตือน</p>
            ) : null}

            <div className={`notify-body ${active ? "" : "is-disabled"}`}>
              <label className="field">
                <span>โทเคน LINE Notify</span>
                <span className="token-row">
                  <input
                    type="password"
                    value={tokenInput}
                    onChange={(event) => setTokenInput(event.target.value)}
                    placeholder="วางโทเคนของคุณ"
                    autoComplete="off"
                  />
                  <button type="button" className="token-save" onClick={saveToken}>
                    บันทึก
                  </button>
                </span>
              </label>
              <p className="field-hint">
                สร้างโทเคนได้ที่ notify-bot.line.me/th แล้วนำมาวางในช่องนี้
              </p>
              {tokenSaved && (
                <p className="field-hint token-saved">บันทึกโทเคนแล้ว</p>
              )}
              <p className="field-hint conn-line">
                <span className="dot dot--idle" />
                ยังไม่เชื่อมต่อระบบแจ้งเตือน
              </p>

              <div className="check-list" role="group" aria-label="เลือกเหตุการณ์ที่จะแจ้งเตือน">
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={settings.notifyAutoOff}
                    onChange={(event) =>
                      updateSettings({ notifyAutoOff: event.target.checked })
                    }
                  />
                  <span>ระบบปิดแอร์อัตโนมัติ</span>
                </label>
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={settings.notifyNoOccupancy}
                    onChange={(event) =>
                      updateSettings({ notifyNoOccupancy: event.target.checked })
                    }
                  />
                  <span>ไม่พบคนในห้องตามเวลาที่ตั้งไว้</span>
                </label>
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={settings.notifyDaily}
                    onChange={(event) =>
                      updateSettings({ notifyDaily: event.target.checked })
                    }
                  />
                  <span>สรุปการใช้งานรายวัน</span>
                </label>
              </div>

              <button
                type="button"
                className="btn btn--ghost btn--block"
                onClick={testNotification}
              >
                <BellIcon size={15} />
                ทดสอบการแจ้งเตือน
              </button>
            </div>
          </section>

          <p className="app-footer">
            Aura · เวอร์ชัน {APP_VERSION} · {APP_RELEASE_ROUNDS} รอบการพัฒนา
          </p>
        </main>
      </div>

      <BottomNav />
    </div>
  );
}

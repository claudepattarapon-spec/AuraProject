import { useState, type FormEvent } from "react";
import Header from "../components/Header";
import BottomNav from "../components/BottomNav";
import Toggle from "../components/Toggle";
import {
  BellIcon,
  ChevronLeftIcon,
  GoogleIcon,
  LockIcon,
  UserIcon,
} from "../components/Icons";
import { useToast } from "../components/Toast";
import { useProfile } from "../state/profileStore";
import { useTheme, type ThemeMode } from "../state/themeStore";
import { APP_RELEASE_ROUNDS, APP_VERSION } from "../lib/version";
import {
  EMAIL_PATTERN,
  authErrorMessage,
  isValidPhone,
  loginWithPassword,
  normalizeEmail,
  registerUser,
  saveNewPassword,
  startGoogleOAuth,
  verifyPasswordResetIdentity,
} from "../lib/auth";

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

type AuthMode = "login" | "signup" | "forgot";

export default function ProfilePage() {
  const {
    email,
    provider,
    signedInAt,
    settings,
    signIn,
    signOut,
    updateSettings,
  } = useProfile();
  const { showToast } = useToast();
  const { mode: themeMode, resolved: resolvedTheme, setMode: setThemeMode } = useTheme();

  const [mode, setMode] = useState<AuthMode>("login");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  const [signupEmail, setSignupEmail] = useState("");
  const [signupPhone, setSignupPhone] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [signupConfirm, setSignupConfirm] = useState("");

  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotPhone, setForgotPhone] = useState("");
  const [resetUserId, setResetUserId] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");

  const [tokenInput, setTokenInput] = useState(settings.lineToken);

  const active = Boolean(email) && settings.lineEnabled;
  const tokenSaved = Boolean(settings.lineToken);

  const changeMode = (next: AuthMode) => {
    setMode(next);
    setError("");
    setNotice("");
    if (next !== "forgot") setResetUserId(null);
  };

  const openForgot = () => {
    setForgotEmail(loginEmail);
    setForgotPhone("");
    setNewPassword("");
    setResetUserId(null);
    setError("");
    setNotice("");
    setMode("forgot");
  };

  const handleLogin = async (event: FormEvent) => {
    event.preventDefault();
    const nextEmail = normalizeEmail(loginEmail);
    if (!EMAIL_PATTERN.test(nextEmail)) {
      setError("กรุณากรอกอีเมลให้ถูกต้อง");
      return;
    }
    if (loginPassword.length < 6) {
      setError("รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const user = await loginWithPassword(nextEmail, loginPassword);
      signIn(user.email, user.provider);
      setLoginPassword("");
      showToast(`ล็อคอินสำเร็จ · ${user.email}`);
    } catch (caught) {
      setError(authErrorMessage(caught, "ล็อคอินไม่สำเร็จ"));
    } finally {
      setBusy(false);
    }
  };

  const handleSignup = async (event: FormEvent) => {
    event.preventDefault();
    const nextEmail = normalizeEmail(signupEmail);
    if (!EMAIL_PATTERN.test(nextEmail)) {
      setError("กรุณากรอกอีเมลให้ถูกต้อง");
      return;
    }
    if (!isValidPhone(signupPhone)) {
      setError("กรุณากรอกเบอร์โทรศัพท์ให้ถูกต้อง");
      return;
    }
    if (signupPassword.length < 6) {
      setError("รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร");
      return;
    }
    if (signupPassword !== signupConfirm) {
      setError("รหัสผ่านทั้งสองช่องไม่ตรงกัน");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const user = await registerUser({
        email: nextEmail,
        phone: signupPhone,
        password: signupPassword,
      });
      signIn(user.email, "email");
      setSignupPassword("");
      setSignupConfirm("");
      showToast(`สมัครสมาชิกและล็อคอินสำเร็จ · ${user.email}`);
    } catch (caught) {
      setError(authErrorMessage(caught, "สมัครสมาชิกไม่สำเร็จ"));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyReset = async (event: FormEvent) => {
    event.preventDefault();
    const nextEmail = normalizeEmail(forgotEmail);
    if (!EMAIL_PATTERN.test(nextEmail)) {
      setError("กรุณากรอกอีเมลให้ถูกต้อง");
      return;
    }
    if (!isValidPhone(forgotPhone)) {
      setError("กรุณากรอกเบอร์โทรศัพท์ให้ถูกต้อง");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const row = await verifyPasswordResetIdentity(nextEmail, forgotPhone);
      setResetUserId(row.id);
      setNotice("ยืนยันอีเมลและเบอร์โทรศัพท์ถูกต้องแล้ว");
    } catch (caught) {
      setResetUserId(null);
      setError(authErrorMessage(caught, "ยืนยันตัวตนไม่สำเร็จ"));
    } finally {
      setBusy(false);
    }
  };

  const handleSavePassword = async (event: FormEvent) => {
    event.preventDefault();
    if (!resetUserId) return;
    if (newPassword.length < 6) {
      setError("รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await saveNewPassword(resetUserId, newPassword);
      setMode("login");
      setLoginEmail(normalizeEmail(forgotEmail));
      setLoginPassword("");
      setResetUserId(null);
      setNewPassword("");
      setNotice("บันทึกรหัสผ่านใหม่แล้ว กรุณาล็อคอิน");
      showToast("บันทึกรหัสผ่านใหม่แล้ว");
    } catch (caught) {
      setError(authErrorMessage(caught, "บันทึกรหัสผ่านใหม่ไม่สำเร็จ"));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await startGoogleOAuth();
    } catch (caught) {
      setError(authErrorMessage(caught, "ล็อคอินด้วย Google ไม่สำเร็จ"));
      setBusy(false);
    }
  };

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

  const heading =
    mode === "login" ? "ล็อคอิน" : mode === "signup" ? "สมัครสมาชิก" : "ลืมรหัสผ่าน";
  const headingHint =
    mode === "login"
      ? "ใช้อีเมลและรหัสผ่าน หรือบัญชี Google"
      : mode === "signup"
        ? "สร้างบัญชีเพื่อปลดล็อคหน้าสถิติ"
        : "ยืนยันตัวตนด้วยอีเมลและเบอร์โทรศัพท์";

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
            <section className="card auth-card" aria-label={heading}>
              <div className="auth-head">
                <span className="auth-icon" aria-hidden="true">
                  {mode === "forgot" ? (
                    <LockIcon size={22} />
                  ) : (
                    <UserIcon size={22} />
                  )}
                </span>
                <div>
                  <h2>{heading}</h2>
                  <p className="card__hint">{headingHint}</p>
                </div>
              </div>

              {mode !== "forgot" && (
                <div className="auth-tabs" role="tablist" aria-label="เลือกวิธีบัญชี">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === "login"}
                    className={`auth-tab ${mode === "login" ? "is-active" : ""}`}
                    onClick={() => changeMode("login")}
                  >
                    ล็อคอิน
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === "signup"}
                    className={`auth-tab ${mode === "signup" ? "is-active" : ""}`}
                    onClick={() => changeMode("signup")}
                  >
                    สมัครสมาชิก
                  </button>
                </div>
              )}

              {error && (
                <p className="field-error auth-alert" role="alert">
                  {error}
                </p>
              )}
              {notice && (
                <p className="auth-success" role="status">
                  {notice}
                </p>
              )}

              {mode === "login" && (
                <>
                  <form onSubmit={handleLogin} noValidate>
                    <label className="field">
                      <span>อีเมล</span>
                      <input
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        autoCapitalize="none"
                        value={loginEmail}
                        onChange={(event) => setLoginEmail(event.target.value)}
                        placeholder="you@example.com"
                      />
                    </label>
                    <label className="field field--password">
                      <span>รหัสผ่าน</span>
                      <input
                        type="password"
                        autoComplete="current-password"
                        value={loginPassword}
                        onChange={(event) => setLoginPassword(event.target.value)}
                        placeholder="อย่างน้อย 6 ตัวอักษร"
                      />
                    </label>
                    <div className="auth-forgot-row">
                      <button
                        type="button"
                        className="auth-link"
                        onClick={openForgot}
                      >
                        ลืมรหัสผ่าน?
                      </button>
                    </div>

                    <button
                      type="submit"
                      className="btn btn--primary btn--block"
                      disabled={busy}
                    >
                      {busy ? "กำลังตรวจสอบ..." : "ล็อคอิน"}
                    </button>
                  </form>

                  <div className="auth-divider" aria-hidden="true">
                    <span>หรือ</span>
                  </div>
                  <button
                    type="button"
                    className="google-btn"
                    onClick={handleGoogle}
                    disabled={busy}
                  >
                    <GoogleIcon size={18} />
                    ล็อคอินด้วย Google
                  </button>
                </>
              )}

              {mode === "signup" && (
                <>
                  <form onSubmit={handleSignup} noValidate>
                    <label className="field">
                      <span>อีเมล</span>
                      <input
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        autoCapitalize="none"
                        value={signupEmail}
                        onChange={(event) => setSignupEmail(event.target.value)}
                        placeholder="you@example.com"
                      />
                    </label>
                    <label className="field">
                      <span>เบอร์โทรศัพท์</span>
                      <input
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        value={signupPhone}
                        onChange={(event) => setSignupPhone(event.target.value)}
                        placeholder="0812345678"
                      />
                    </label>
                    <label className="field">
                      <span>รหัสผ่าน</span>
                      <input
                        type="password"
                        autoComplete="new-password"
                        value={signupPassword}
                        onChange={(event) => setSignupPassword(event.target.value)}
                        placeholder="อย่างน้อย 6 ตัวอักษร"
                      />
                    </label>
                    <label className="field">
                      <span>ยืนยันรหัสผ่าน</span>
                      <input
                        type="password"
                        autoComplete="new-password"
                        value={signupConfirm}
                        onChange={(event) => setSignupConfirm(event.target.value)}
                        placeholder="กรอกรหัสผ่านอีกครั้ง"
                      />
                    </label>
                    <p className="field-hint">
                      เบอร์โทรศัพท์ใช้ยืนยันตัวตนตอนลืมรหัสผ่าน
                    </p>

                    <button
                      type="submit"
                      className="btn btn--primary btn--block"
                      disabled={busy}
                    >
                      {busy ? "กำลังสมัคร..." : "สมัครสมาชิก"}
                    </button>
                  </form>

                  <div className="auth-divider" aria-hidden="true">
                    <span>หรือ</span>
                  </div>
                  <button
                    type="button"
                    className="google-btn"
                    onClick={handleGoogle}
                    disabled={busy}
                  >
                    <GoogleIcon size={18} />
                    ล็อคอินด้วย Google
                  </button>
                </>
              )}

              {mode === "forgot" && (
                <>
                  {!resetUserId ? (
                    <form onSubmit={handleVerifyReset} noValidate>
                      <p className="auth-copy">
                        กรอกอีเมลและเบอร์โทรศัพท์ที่ใช้ตอนสมัคร เพื่อยืนยันตัวตน
                      </p>
                      <label className="field">
                        <span>อีเมลเต็มๆ</span>
                        <input
                          type="email"
                          inputMode="email"
                          autoComplete="email"
                          autoCapitalize="none"
                          value={forgotEmail}
                          onChange={(event) => {
                            setForgotEmail(event.target.value);
                            setResetUserId(null);
                            setNotice("");
                          }}
                          placeholder="you@example.com"
                        />
                      </label>
                      <label className="field">
                        <span>เบอร์โทรศัพท์ที่ใส่ตอนสมัคร</span>
                        <input
                          type="tel"
                          inputMode="tel"
                          autoComplete="tel"
                          value={forgotPhone}
                          onChange={(event) => {
                            setForgotPhone(event.target.value);
                            setResetUserId(null);
                            setNotice("");
                          }}
                          placeholder="0812345678"
                        />
                      </label>
                      <button
                        type="submit"
                        className="btn btn--primary btn--block"
                        disabled={busy}
                      >
                        {busy ? "กำลังตรวจสอบ..." : "ยืนยันอีเมลและเบอร์โทร"}
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleSavePassword} noValidate>
                      <p className="auth-copy">
                        ยืนยันตัวตนแล้ว ตั้งรหัสผ่านใหม่สำหรับ {normalizeEmail(forgotEmail)}
                      </p>
                      <label className="field">
                        <span>รหัสผ่านใหม่</span>
                        <input
                          type="password"
                          autoComplete="new-password"
                          value={newPassword}
                          onChange={(event) => setNewPassword(event.target.value)}
                          placeholder="อย่างน้อย 6 ตัวอักษร"
                          autoFocus
                        />
                      </label>
                      <button
                        type="submit"
                        className="btn btn--primary btn--block"
                        disabled={busy}
                      >
                        {busy ? "กำลังบันทึก..." : "บันทึกรหัสผ่านใหม่"}
                      </button>
                    </form>
                  )}

                  <button
                    type="button"
                    className="auth-back"
                    onClick={() => changeMode("login")}
                  >
                    <ChevronLeftIcon size={15} />
                    กลับไปล็อคอิน
                  </button>
                </>
              )}

              <p className="field-hint auth-note">
                <LockIcon size={12} />
                {mode === "signup"
                  ? "รหัสผ่านถูกเข้ารหัสก่อนบันทึก และใช้เฉพาะบัญชี Aura"
                  : "ข้อมูลบัญชีใช้สำหรับล็อคอินและรับแจ้งเตือนจาก Aura"}
              </p>
            </section>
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

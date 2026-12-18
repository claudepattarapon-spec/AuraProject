import { useState, type FormEvent } from "react";
import { ChevronLeftIcon, GoogleIcon, LockIcon, UserIcon } from "./Icons";
import { useToast } from "./Toast";
import { useProfile } from "../state/profileStore";
import {
  EMAIL_PATTERN,
  authErrorMessage,
  loginWithPassword,
  normalizeEmail,
  registerUser,
  requestPasswordReset,
  startGoogleOAuth,
  updatePassword,
} from "../lib/auth";

type AuthMode = "login" | "signup" | "forgot";

/** ฟอร์มล็อคอิน / สมัครสมาชิก / ลืมรหัสผ่าน / ตั้งรหัสผ่านใหม่ */
export default function AuthCard() {
  const { email, recovering, finishRecovery } = useProfile();
  const { showToast } = useToast();

  const [mode, setMode] = useState<AuthMode>("login");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [signupConfirm, setSignupConfirm] = useState("");

  const [forgotEmail, setForgotEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const changeMode = (next: AuthMode) => {
    setMode(next);
    setError("");
    setNotice("");
  };

  const openForgot = () => {
    setForgotEmail(loginEmail);
    setNewPassword("");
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
    if (signupPassword.length < 8) {
      setError("รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร");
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
        password: signupPassword,
      });
      setSignupPassword("");
      setSignupConfirm("");
      if (user.needsConfirmation) {
        setLoginEmail(user.email);
        setMode("login");
        setNotice("ส่งอีเมลยืนยันแล้ว กรุณาเปิดลิงก์ในอีเมล แล้วกลับมาล็อคอิน");
      } else {
        showToast(`สมัครสมาชิกและล็อคอินสำเร็จ · ${user.email}`);
      }
    } catch (caught) {
      setError(authErrorMessage(caught, "สมัครสมาชิกไม่สำเร็จ"));
    } finally {
      setBusy(false);
    }
  };

  const handleSendReset = async (event: FormEvent) => {
    event.preventDefault();
    const nextEmail = normalizeEmail(forgotEmail);
    if (!EMAIL_PATTERN.test(nextEmail)) {
      setError("กรุณากรอกอีเมลให้ถูกต้อง");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await requestPasswordReset(nextEmail);
      setNotice("ส่งลิงก์รีเซ็ตรหัสผ่านไปที่อีเมลแล้ว (ถ้าอีเมลนี้มีบัญชี)");
    } catch (caught) {
      setError(authErrorMessage(caught, "ส่งลิงก์รีเซ็ตไม่สำเร็จ"));
    } finally {
      setBusy(false);
    }
  };

  const handleSavePassword = async (event: FormEvent) => {
    event.preventDefault();
    if (newPassword.length < 8) {
      setError("รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await updatePassword(newPassword);
      setNewPassword("");
      finishRecovery();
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

  const heading =
    mode === "login" ? "ล็อคอิน" : mode === "signup" ? "สมัครสมาชิก" : "ลืมรหัสผ่าน";
  const headingHint =
    mode === "login"
      ? "ใช้อีเมลและรหัสผ่าน หรือบัญชี Google"
      : mode === "signup"
        ? "สร้างบัญชีเพื่อปลดล็อคหน้าสถิติ"
        : "ส่งลิงก์รีเซ็ตรหัสผ่านไปที่อีเมล";

  if (recovering) {
    return (
      <section className="card auth-card" aria-label="ตั้งรหัสผ่านใหม่">
        <div className="auth-head">
          <span className="auth-icon" aria-hidden="true">
            <LockIcon size={22} />
          </span>
          <div>
            <h2>ตั้งรหัสผ่านใหม่</h2>
            <p className="card__hint">สำหรับ {email}</p>
          </div>
        </div>
        {error && (
          <p className="field-error auth-alert" role="alert">
            {error}
          </p>
        )}
        <form onSubmit={handleSavePassword} noValidate>
          <label className="field">
            <span>รหัสผ่านใหม่</span>
            <input
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              placeholder="อย่างน้อย 8 ตัวอักษร"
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
      </section>
    );
  }

  return (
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
                placeholder="รหัสผ่าน"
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
              <span>รหัสผ่าน</span>
              <input
                type="password"
                autoComplete="new-password"
                value={signupPassword}
                onChange={(event) => setSignupPassword(event.target.value)}
                placeholder="อย่างน้อย 8 ตัวอักษร"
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
          <form onSubmit={handleSendReset} noValidate>
            <p className="auth-copy">
              กรอกอีเมลที่ใช้สมัคร ระบบจะส่งลิงก์สำหรับตั้งรหัสผ่านใหม่ให้
            </p>
            <label className="field">
              <span>อีเมล</span>
              <input
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                value={forgotEmail}
                onChange={(event) => {
                  setForgotEmail(event.target.value);
                  setNotice("");
                }}
                placeholder="you@example.com"
              />
            </label>
            <button
              type="submit"
              className="btn btn--primary btn--block"
              disabled={busy}
            >
              {busy ? "กำลังส่ง..." : "ส่งลิงก์รีเซ็ตรหัสผ่าน"}
            </button>
          </form>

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
          ? "รหัสผ่านถูกเก็บอย่างปลอดภัยโดย Supabase Auth"
          : "ข้อมูลบัญชีใช้สำหรับล็อคอินและรับแจ้งเตือนจาก Aura"}
      </p>
    </section>
  );
}

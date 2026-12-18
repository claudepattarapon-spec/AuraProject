import type { ReactNode } from "react";
import AuthCard from "./AuthCard";
import { useProfile } from "../state/profileStore";
import { APP_VERSION } from "../lib/version";

const base = import.meta.env.BASE_URL;

/** ต้องล็อคอินก่อนเข้าใช้งาน (หรือกำลังตั้งรหัสผ่านใหม่จากลิงก์อีเมล) */
export default function AuthGate({ children }: { children: ReactNode }) {
  const { email, authReady, recovering } = useProfile();

  if (!authReady) {
    return (
      <div className="splash" role="status" aria-label="กำลังโหลด">
        <span className="splash__ring" aria-hidden="true" />
        <img className="splash__logo" src={`${base}aura-logo.png`} alt="" width={84} height={84} />
        <span className="splash__word">AURA</span>
      </div>
    );
  }

  if (email && !recovering) return <>{children}</>;

  return (
    <div className="welcome">
      <div className="welcome__bg" aria-hidden="true">
        <span className="welcome__ring welcome__ring--1" />
        <span className="welcome__ring welcome__ring--2" />
        <span className="welcome__ring welcome__ring--3" />
        <span className="welcome__grid" />
        {Array.from({ length: 14 }, (_, i) => (
          <span key={i} className={`welcome__dot welcome__dot--${i + 1}`} />
        ))}
      </div>

      <section className="welcome__hero">
        <span className="welcome__badge">
          <img src={`${base}aura-logo.png`} alt="โลโก้ Aura" width={92} height={92} />
        </span>
        <h1 className="welcome__title">
          <span>AURA</span>
        </h1>
        <p className="welcome__tag">Smart Room Control</p>
        <p className="welcome__desc">
          ควบคุมแอร์และไฟ NeoPixel ในห้องของคุณ
          <br />
          พร้อมระบบปิดแอร์อัตโนมัติเมื่อไม่มีคน
        </p>
        <ul className="welcome__points" aria-label="จุดเด่น">
          <li>ควบคุมผ่านบลูทูธและ Wi-Fi</li>
          <li>ปิดอัตโนมัติเมื่อไม่มีคน</li>
          <li>ปลอดภัยด้วยบัญชีส่วนตัว</li>
        </ul>
      </section>

      <main className="welcome__panel">
        <div className="welcome__sheet">
          <AuthCard />
          <p className="welcome__foot">Aura · เวอร์ชัน {APP_VERSION}</p>
        </div>
      </main>
    </div>
  );
}

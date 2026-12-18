import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import AuthCard from "./AuthCard";
import AuraLogo from "./AuraLogo";
import { useProfile } from "../state/profileStore";
import { APP_VERSION } from "../lib/version";

/** ต้องล็อคอินก่อนเข้าใช้งาน (หรือกำลังตั้งรหัสผ่านใหม่จากลิงก์อีเมล) */
let introPlayed = false;
const reduceMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** โลโก้เต็มจอประกอบร่าง แล้วย้ายไปอยู่ตำแหน่งบนหน้าล็อคอิน */
function useIntro(active: boolean) {
  const [phase, setPhase] = useState<"assemble" | "move" | "done">(
    !introPlayed && !reduceMotion() ? "assemble" : "done",
  );
  const heroRef = useRef<HTMLSpanElement>(null);
  const bigRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!active || introPlayed || reduceMotion()) return;
    const t1 = window.setTimeout(() => setPhase("move"), 2900);
    const t2 = window.setTimeout(() => {
      introPlayed = true;
      setPhase("done");
    }, 3800);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [active]);

  useLayoutEffect(() => {
    if (phase !== "move") return;
    const big = bigRef.current;
    const hero = heroRef.current;
    if (!big || !hero) return;
    const a = big.getBoundingClientRect();
    const b = hero.getBoundingClientRect();
    const s = b.width / a.width;
    const dx = b.left + b.width / 2 - (a.left + a.width / 2);
    const dy = b.top + b.height / 2 - (a.top + a.height / 2);
    big.style.transform = `translate(${dx}px, ${dy}px) scale(${s})`;
  }, [phase]);

  const skip = () => {
    introPlayed = true;
    setPhase("done");
  };

  return { phase, heroRef, bigRef, skip };
}

let enterPlayed = false;

/** หลังล็อคอิน/เปิดแอป: โลโก้ประกอบกลางจอ แล้วบินไปอยู่ที่โลโก้ใน header */
function EnterIntro() {
  const [phase, setPhase] = useState<"off" | "assemble" | "fly">(
    enterPlayed || reduceMotion() ? "off" : "assemble",
  );
  const bigRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (phase === "off") return;
    document.documentElement.classList.add("entering");
    const t1 = window.setTimeout(() => {
      const big = bigRef.current;
      const target = document.querySelector(".app-header .logo-mark");
      if (big && target) {
        const a = big.getBoundingClientRect();
        const b = target.getBoundingClientRect();
        const sc = b.width / a.width;
        big.style.transform = `translate(${b.left + b.width / 2 - (a.left + a.width / 2)}px, ${
          b.top + b.height / 2 - (a.top + a.height / 2)
        }px) scale(${sc})`;
      }
      setPhase("fly");
    }, 2500);
    const t2 = window.setTimeout(() => {
      enterPlayed = true;
      setPhase("off");
    }, 3500);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (phase === "off") document.documentElement.classList.remove("entering");
  }, [phase]);

  if (phase === "off") return null;
  return (
    <div
      className={`intro enter-intro enter-intro--${phase}`}
      aria-hidden="true"
      onClick={() => {
        enterPlayed = true;
        setPhase("off");
      }}
    >
      <div className="intro__logo" ref={bigRef}>
        <AuraLogo size={Math.min(280, window.innerWidth - 80)} />
      </div>
    </div>
  );
}

export default function AuthGate({ children }: { children: ReactNode }) {
  const { email, authReady, recovering } = useProfile();
  const showLogin = authReady && (!email || recovering);
  const { phase, heroRef, bigRef, skip } = useIntro(showLogin);

  if (!authReady) {
    return (
      <div className="splash" role="status" aria-label="กำลังโหลด">
        <span className="splash__ring" aria-hidden="true" />
        <AuraLogo size={120} className="aura-logo--loop" />
        <span className="splash__word">AURA</span>
      </div>
    );
  }

  if (email && !recovering)
    return (
      <>
        {children}
        <EnterIntro />
      </>
    );

  return (
    <div className={`welcome welcome--${phase}`}>
      {phase !== "done" && (
        <div
          className={`intro intro--${phase}`}
          aria-hidden="true"
          onClick={skip}
        >
          <div className="intro__logo" ref={bigRef}>
            <AuraLogo size={Math.min(300, window.innerWidth - 80)} />
          </div>
        </div>
      )}
      <div className="welcome__bg" aria-hidden="true">
        <span className="welcome__ring welcome__ring--1" />
        <span className="welcome__ring welcome__ring--2" />
        <span className="welcome__ring welcome__ring--3" />
        <span className="welcome__grid" />
        <span className="welcome__aurora welcome__aurora--1" />
        <span className="welcome__aurora welcome__aurora--2" />
        <span className="welcome__beam welcome__beam--1" />
        <span className="welcome__beam welcome__beam--2" />
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} className={`welcome__spark welcome__spark--${i + 1}`} />
        ))}
        <span className="welcome__wave" />
        {Array.from({ length: 14 }, (_, i) => (
          <span key={i} className={`welcome__dot welcome__dot--${i + 1}`} />
        ))}
      </div>

      <section className="welcome__hero">
        <span className="welcome__logo welcome__logo--halo" ref={heroRef} style={{ opacity: phase === "done" ? 1 : 0 }}>
          <AuraLogo size={190} still />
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

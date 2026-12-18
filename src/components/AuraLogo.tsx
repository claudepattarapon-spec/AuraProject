const base = import.meta.env.BASE_URL;
const LAYERS = ["disc", "ring", "glow", "stars", "orbit", "word"] as const;

/** โลโก้ Aura ที่ประกอบจาก 6 เลเยอร์ พร้อมอนิเมชันเข้ามาประกอบกัน */
export default function AuraLogo({ size = 200, className = "", still = false }: { size?: number; className?: string; still?: boolean }) {
  return (
    <span
      className={`aura-logo ${still ? "aura-logo--still" : ""} ${className}`}
      style={{ width: size, height: size }}
      role="img"
      aria-label="โลโก้ Aura"
    >
      {LAYERS.map((k) => (
        <img
          key={k}
          className={`aura-logo__l aura-logo__l--${k}`}
          src={`${base}logo/${k}.png`}
          alt=""
          draggable={false}
        />
      ))}
    </span>
  );
}

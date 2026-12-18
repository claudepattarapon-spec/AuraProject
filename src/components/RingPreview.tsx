const LED_COUNT = 24;
const CENTER = 90;
const RADIUS = 62;
const LED_RADIUS = 4.6;

export default function RingPreview({
  color,
  brightness,
}: {
  color: string;
  brightness: number;
}) {
  const level = brightness / 100;

  const leds = Array.from({ length: LED_COUNT }, (_, index) => {
    const angle = (index / LED_COUNT) * Math.PI * 2 - Math.PI / 2;
    return {
      key: index,
      cx: CENTER + RADIUS * Math.cos(angle),
      cy: CENTER + RADIUS * Math.sin(angle),
    };
  });

  return (
    <div className="ring-wrap">
      <svg
        viewBox="0 0 180 180"
        width="176"
        height="176"
        role="img"
        aria-label={`พรีวิวไฟ NeoPixel สี ${color} ความสว่าง ${brightness}%`}
      >
        <defs>
          <radialGradient id="ringGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={color} stopOpacity={0.28 * level} />
            <stop offset="70%" stopColor={color} stopOpacity={0.08 * level} />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx={CENTER} cy={CENTER} r="78" fill="url(#ringGlow)" />
        <circle
          cx={CENTER}
          cy={CENTER}
          r={RADIUS}
          fill="none"
          stroke="var(--line)"
          strokeWidth="14"
        />
        {leds.map((led) => (
          <circle
            key={led.key}
            cx={led.cx}
            cy={led.cy}
            r={LED_RADIUS}
            fill={color}
            opacity={0.16 + 0.84 * level}
            style={{
              filter: level > 0.05 ? `drop-shadow(0 0 ${2 + 5 * level}px ${color})` : "none",
              transition: "fill .25s ease, opacity .25s ease",
            }}
          />
        ))}
        <text
          x={CENTER}
          y={CENTER + 2}
          textAnchor="middle"
          className="ring-value"
          fill={level > 0.3 ? "var(--ink)" : "var(--muted)"}
        >
          {brightness}%
        </text>
        <text x={CENTER} y={CENTER + 22} textAnchor="middle" className="ring-label">
          ความสว่าง
        </text>
      </svg>
    </div>
  );
}

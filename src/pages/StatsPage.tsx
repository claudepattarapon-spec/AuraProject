import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Header from "../components/Header";
import BottomNav from "../components/BottomNav";
import { CalendarIcon, LockIcon } from "../components/Icons";
import { useProfile } from "../state/profileStore";
import { useRoom } from "../state/roomStore";

type Range = "day" | "week" | "month";
type Bucket = { auto: number; manual: number };

const pad = (value: number) => String(value).padStart(2, "0");

const toISODate = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const parseISODate = (value: string) => {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
};

const dayDiff = (a: Date, b: Date) =>
  Math.round(
    (new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime() -
      new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime()) /
      86400000,
  );

const thaiDate = new Intl.DateTimeFormat("th-TH", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

const thaiTime = new Intl.DateTimeFormat("th-TH", {
  hour: "2-digit",
  minute: "2-digit",
});

function LockedStats() {
  const navigate = useNavigate();

  return (
    <div className="page">
      <div className="screen">
        <Header />

        <div className="band">
          <span>สถิติ</span>
          <span className="band__meta">ต้องล็อคอินก่อน</span>
        </div>

        <main className="page__body stats-lock-body">
          <section className="card stats-lock" aria-label="กรุณาล็อคอิน">
            <span className="stats-lock__icon" aria-hidden="true">
              <LockIcon size={28} />
            </span>
            <h2>กรุณาล็อคอิน</h2>
            <p>ล็อคอินเพื่อดูบันทึกการเปิด–ปิดและสถิติการใช้งาน</p>
            <button
              type="button"
              className="btn btn--primary btn--block"
              onClick={() => navigate("/profile")}
            >
              ไปหน้าล็อคอิน
            </button>
          </section>
        </main>
      </div>

      <BottomNav />
    </div>
  );
}

export default function StatsPage() {
  const { email } = useProfile();
  return email ? <StatsContent /> : <LockedStats />;
}

function StatsContent() {
  const { events, rooms } = useRoom();
  const [dateValue, setDateValue] = useState(() => toISODate(new Date()));
  const [range, setRange] = useState<Range>("day");

  const selectedDate = parseISODate(dateValue);
  const today = toISODate(new Date());

  const { filtered, buckets, labels, maxTotal, autoOff, manualOff } = useMemo(() => {
    const end = new Date(selectedDate);
    end.setHours(23, 59, 59, 999);
    const start = new Date(selectedDate);
    start.setHours(0, 0, 0, 0);
    if (range === "week") start.setDate(start.getDate() - 6);
    if (range === "month") start.setDate(start.getDate() - 29);

    const inRange = events
      .filter((event) => event.at >= start.getTime() && event.at <= end.getTime())
      .sort((a, b) => b.at - a.at);

    let nextBuckets: Bucket[] = [];
    let nextLabels: string[] = [];

    if (range === "day") {
      nextBuckets = Array.from({ length: 24 }, () => ({ auto: 0, manual: 0 }));
      nextLabels = nextBuckets.map((_, hour) => `${pad(hour)}:00`);
      for (const event of inRange) {
        if (event.action !== "off") continue;
        const hour = new Date(event.at).getHours();
        nextBuckets[hour][event.source === "auto" ? "auto" : "manual"] += 1;
      }
    } else {
      const days = range === "week" ? 7 : 30;
      nextBuckets = Array.from({ length: days }, () => ({ auto: 0, manual: 0 }));
      nextLabels = Array.from({ length: days }, (_, index) => {
        const day = new Date(start);
        day.setDate(start.getDate() + index);
        return `${day.getDate()}/${day.getMonth() + 1}`;
      });
      for (const event of inRange) {
        if (event.action !== "off") continue;
        const index = dayDiff(new Date(event.at), start);
        if (index >= 0 && index < days) {
          nextBuckets[index][event.source === "auto" ? "auto" : "manual"] += 1;
        }
      }
    }

    const auto = nextBuckets.reduce((sum, bucket) => sum + bucket.auto, 0);
    const manual = nextBuckets.reduce((sum, bucket) => sum + bucket.manual, 0);
    const max = Math.max(1, ...nextBuckets.map((bucket) => bucket.auto + bucket.manual));

    return {
      filtered: inRange,
      buckets: nextBuckets,
      labels: nextLabels,
      maxTotal: max,
      autoOff: auto,
      manualOff: manual,
    };
  }, [events, range, selectedDate]);

  const totalOff = autoOff + manualOff;
  const rangeLabel =
    range === "day"
      ? `วันที่ ${thaiDate.format(selectedDate)}`
      : range === "week"
        ? "7 วันล่าสุด"
        : "30 วันล่าสุด";

  const showLabel = (index: number) => {
    if (range === "day") return index % 6 === 0;
    if (range === "week") return true;
    return index % 5 === 0;
  };

  const roomName = (roomId: string) =>
    rooms.find((room) => room.id === roomId)?.name ?? "Room";

  return (
    <div className="page">
      <div className="screen">
        <Header />

        <div className="band">
          <span>สถิติ</span>
          <span className="band__meta">บันทึกการเปิด–ปิด</span>
        </div>

        <main className="page__body stats-body">
          <section className="card stats-controls" aria-label="เลือกช่วงเวลาที่ดู">
            <label className="date-field">
              <CalendarIcon size={17} />
              <span className="date-field__text">
                <span className="date-field__label">วันที่</span>
                <span className="date-field__value">{thaiDate.format(selectedDate)}</span>
              </span>
              <input
                type="date"
                value={dateValue}
                max={today}
                onChange={(event) => setDateValue(event.target.value || today)}
                aria-label="เลือกวันที่ที่ต้องการดู"
              />
            </label>

            <div className="range-tabs" role="group" aria-label="ช่วงเวลาที่ดู">
              {(
                [
                  ["day", "รายวัน"],
                  ["week", "7 วัน"],
                  ["month", "30 วัน"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={`range-tab ${range === value ? "is-active" : ""}`}
                  onClick={() => setRange(value)}
                  aria-pressed={range === value}
                >
                  {label}
                </button>
              ))}
            </div>
          </section>

          <div className="summary-grid">
            <div className="summary-tile">
              <span className="summary-tile__value">{totalOff}</span>
              <span className="summary-tile__label">ปิดทั้งหมด</span>
            </div>
            <div className="summary-tile summary-tile--auto">
              <span className="summary-tile__value">{autoOff}</span>
              <span className="summary-tile__label">ระบบปิดให้</span>
            </div>
            <div className="summary-tile summary-tile--manual">
              <span className="summary-tile__value">{manualOff}</span>
              <span className="summary-tile__label">เราปิดเอง</span>
            </div>
          </div>

          <section className="card chart-card" aria-label="กราฟจำนวนครั้งที่ปิดแอร์">
            <div className="chart-head">
              <div>
                <h2>จำนวนครั้งที่ปิด</h2>
                <p className="card__hint">{rangeLabel}</p>
              </div>
              <div className="legend">
                <span className="legend__item legend__item--auto">
                  <i aria-hidden="true" />
                  ระบบ
                </span>
                <span className="legend__item legend__item--manual">
                  <i aria-hidden="true" />
                  เรา
                </span>
              </div>
            </div>

            <div
              className="chart"
              role="img"
              aria-label={`กราฟจำนวนครั้งที่ปิด ระบบปิดให้ ${autoOff} ครั้ง และผู้ใช้ปิดเอง ${manualOff} ครั้ง`}
            >
              {buckets.map((bucket, index) => {
                const total = bucket.auto + bucket.manual;
                return (
                  <div
                    className="chart__col"
                    key={labels[index]}
                    title={`${labels[index]} · ระบบ ${bucket.auto} · เรา ${bucket.manual}`}
                  >
                    <div
                      className={`chart__bar ${total === 0 ? "chart__bar--empty" : ""}`}
                      style={{ height: total === 0 ? "3px" : `${Math.max(6, (total / maxTotal) * 100)}%` }}
                    >
                      {bucket.manual > 0 && (
                        <span
                          className="chart__seg chart__seg--manual"
                          style={{ flexGrow: bucket.manual }}
                        />
                      )}
                      {bucket.auto > 0 && (
                        <span
                          className="chart__seg chart__seg--auto"
                          style={{ flexGrow: bucket.auto }}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="chart__labels" aria-hidden="true">
              {labels.map((label, index) => (
                <span key={label}>{showLabel(index) ? (range === "day" ? label.slice(0, 2) : label) : ""}</span>
              ))}
            </div>
          </section>

          <section className="card events-card" aria-label="รายการบันทึกล่าสุด">
            <div className="chart-head">
              <div>
                <h2>รายการล่าสุด</h2>
                <p className="card__hint">{filtered.length} รายการในช่วงนี้</p>
              </div>
            </div>

            {filtered.length === 0 ? (
              <div className="empty-state">
                ยังไม่มีการบันทึกในช่วงนี้
                <br />
                กดเปิดหรือปิดอุปกรณ์ในหน้าห้องเพื่อเริ่มบันทึก
              </div>
            ) : (
              <div className="event-list">
                {filtered.slice(0, 40).map((event) => (
                  <div className="event-row" key={event.id}>
                    <span className="event-time">{thaiTime.format(new Date(event.at))}</span>
                    <span className="event-body">
                      <span className="event-title">
                        {event.action === "off" ? "ปิด" : "เปิด"} {event.deviceName}
                      </span>
                      <span className="event-sub">
                        {roomName(event.roomId)}
                        {range !== "day"
                          ? ` · ${thaiDate.format(new Date(event.at))}`
                          : ""}
                      </span>
                    </span>
                    <span
                      className={`badge ${
                        event.source === "auto" ? "badge--auto" : "badge--manual"
                      }`}
                    >
                      {event.source === "auto"
                        ? "ระบบปิดให้"
                        : event.action === "off"
                          ? "เราปิดเอง"
                          : "เราเปิดเอง"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </main>
      </div>

      <BottomNav />
    </div>
  );
}

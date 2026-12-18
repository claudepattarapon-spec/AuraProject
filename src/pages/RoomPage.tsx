import { useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import type { CSSProperties } from "react";
import Header from "../components/Header";
import BottomNav from "../components/BottomNav";
import Toggle from "../components/Toggle";
import RingPreview from "../components/RingPreview";
import AddDeviceModal from "../components/AddDeviceModal";
import {
  ChevronLeftIcon,
  DoorIcon,
  PersonWaveIcon,
  PlusIcon,
  PowerIcon,
  SnowIcon,
} from "../components/Icons";
import { useToast } from "../components/Toast";
import { useAuraDevice } from "../hooks/useAuraDevice";
import { useConnection } from "../state/connectionStore";
import {
  formatTime,
  MAX_MINUTES,
  MIN_MINUTES,
  useRoom,
} from "../state/roomStore";
import { initialRoomState, isCountingDown, type Action } from "../state/roomReducer";

const PRESET_COLORS = [
  { name: "มินต์", value: "#34D399" },
  { name: "ฟ้า", value: "#38BDF8" },
  { name: "ม่วง", value: "#A78BFA" },
  { name: "คอรัล", value: "#FB7185" },
  { name: "ส้มอุ่น", value: "#FBBF24" },
  { name: "ขาวนวล", value: "#F4F1E8" },
];

const COMMAND_LABELS: Record<string, string> = {
  ON: "เปิด (ON)",
  OFF: "ปิด (OFF)",
  LEARNED_ON: "บันทึกรหัสเปิดแล้ว",
  LEARNED_OFF: "บันทึกรหัสปิดแล้ว",
  NO_CODE: "ยังไม่มีรหัส IR — เรียนรู้รีโมตก่อน",
  READY: "พร้อมใช้งาน",
  IDLE: "ยังไม่มีคำสั่ง",
};

export default function RoomPage() {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { isConnected } = useConnection();
  const { rooms, states, dispatchRoom, setDeviceName } = useRoom();
  const { row, isOnline, setFan, pending, transport } = useAuraDevice();
  const [addDeviceOpen, setAddDeviceOpen] = useState(false);
  const boardOnline = isOnline;
  const connected = boardOnline;
  const fanOn = Boolean(row?.fan_on);
  const lastCommand = row?.last_command ?? null;
  const lastCommandLabel = lastCommand ? COMMAND_LABELS[lastCommand] ?? lastCommand : "ยังไม่มีคำสั่ง";

  const room = rooms.find((item) => item.id === roomId);
  const roomName = room?.name ?? "Room";
  const state = (roomId ? states[roomId] : undefined) ?? initialRoomState;
  const dispatch = (action: Action) => {
    if (roomId) dispatchRoom(roomId, action);
  };

  const countdownActive = isCountingDown(state);
  const totalSeconds = state.timerMinutes * 60;
  const progress = totalSeconds > 0 ? state.remaining / totalSeconds : 0;

  const deviceStatus = fanOn ? "เปิดอยู่" : "ปิดอยู่";
  const occupancyStatus = row?.presence_detected ? "พบสิ่งมีชีวิต" : "ไม่พบสิ่งมีชีวิต";

  let countdownTone: "active" | "paused" | "off" = "paused";
  let countdownLabel = "หยุดชั่วคราว";
  if (!connected) {
    countdownTone = "paused";
    countdownLabel = "ยังไม่เชื่อมต่อ";
  } else if (!state.acOn) {
    countdownTone = "off";
    countdownLabel = "ปิดแอร์แล้ว";
  } else if (!state.timerEnabled) {
    countdownTone = "paused";
    countdownLabel = "ปิดโหมดตั้งเวลา";
  } else if (state.occupancy) {
    countdownTone = "paused";
    countdownLabel = "รอไม่พบคนในห้อง";
  } else if (countdownActive) {
    countdownTone = "active";
    countdownLabel = "กำลังนับถอยหลัง";
  }

  const minutePct = ((state.timerMinutes - MIN_MINUTES) / (MAX_MINUTES - MIN_MINUTES)) * 100;
  const displaySeconds = state.acOn ? state.remaining : 0;
  const displayProgress = connected && state.acOn ? progress : 0;
  const heroTime = connected ? formatTime(displaySeconds) : "--:--";

  const handleFan = async (on: boolean) => {
    if (!boardOnline) {
      showToast("ยังไม่เชื่อมต่อบอร์ด Aura — กลับไปกดเชื่อมต่อก่อนสั่งงาน");
      return;
    }
    if (on === fanOn) {
      showToast(on ? "พัดลมเปิดอยู่แล้ว" : "พัดลมปิดอยู่แล้ว");
      return;
    }
    const ok = await setFan(on);
    showToast(
      ok
        ? `ส่งคำสั่ง${on ? "เปิด" : "ปิด"}ไปที่บอร์ดแล้ว`
        : "ส่งคำสั่งไม่สำเร็จ — ตรวจสอบการเชื่อมต่ออีกครั้ง",
    );
  };

  if (!isConnected) return <Navigate to="/" replace />;

  if (!row) {
    return (
      <div className="page">
        <div className="screen">
          <Header />
          <div className="band band--detail">
            <button
              type="button"
              className="back-btn"
              onClick={() => navigate("/")}
              aria-label="กลับไปหน้ารายการห้อง"
            >
              <ChevronLeftIcon size={18} />
            </button>
            <span className="band__title">Room</span>
            <span className="band__meta">กำลังตรวจสอบ</span>
          </div>
          <main className="page__body detail-body">
            <div className="dashed-panel">
              <div className="connect-empty" aria-live="polite">
                <span className="connect-icon" aria-hidden="true">
                  <span className="btn-spinner" />
                </span>
                <h2 className="connect-title">กำลังตรวจสอบสถานะบอร์ด</h2>
                <p className="connect-text">รอสักครู่ ระบบกำลังอ่านสถานะจาก Aura</p>
              </div>
            </div>
          </main>
        </div>
        <BottomNav />
      </div>
    );
  }

  if (!isOnline) return <Navigate to="/" replace />;

  return (
    <div className="page">
      <div className="screen">
        <Header />

        <div className="band band--detail">
          <button
            type="button"
            className="back-btn"
            onClick={() => navigate("/")}
            aria-label="กลับไปหน้ารายการห้อง"
          >
            <ChevronLeftIcon size={18} />
          </button>
          <span className="band__title">Room</span>
          <span className="band__meta">ควบคุม</span>
        </div>

        <main className="page__body detail-body">
          <section className="card room-summary" aria-label="ภาพรวมห้อง">
            <div className="room-summary__head">
              <span className="room-card__icon">
                <DoorIcon size={22} />
              </span>
              <div className="room-summary__title">
                <h1 className="room-card__title">{roomName}</h1>
                <p className="room-card__sub">
                  บอร์ด : {boardOnline ? "เชื่อมต่อแล้ว" : "ยังไม่เชื่อมต่อ"}
                </p>
              </div>
              <button
                type="button"
                className="room-add-btn"
                onClick={() => setAddDeviceOpen(true)}
                aria-label="เพิ่มอุปกรณ์"
                title="เพิ่มอุปกรณ์"
              >
                <PlusIcon size={16} />
              </button>
            </div>

            <div className="status-grid">
              <div className="status-tile">
                <span className="status-tile__label">
                  <SnowIcon size={13} />
                  สถานะอุปกรณ์
                </span>
                <span className="status-tile__value">
                  <span className={`dot ${fanOn ? "dot--pulse" : "dot--off"}`} />
                  {deviceStatus}
                </span>
              </div>

              <div className="status-tile">
                <span className="status-tile__label">
                  <PersonWaveIcon size={13} />
                  คนในห้อง
                </span>
                <span className="status-tile__value">
                  <span className={`dot ${row.presence_detected ? "dot--pulse" : "dot--off"}`} />
                  {occupancyStatus}
                </span>
              </div>
            </div>

            <div className="hero">
              <p className="hero__label">ก่อนปิดแอร์อัตโนมัติ</p>
              <div
                className={`hero__time hero__time--${countdownTone}`}
                aria-live="polite"
                aria-label={connected ? `เหลือเวลา ${formatTime(displaySeconds)}` : "ยังไม่เชื่อมต่อ"}
              >
                {heroTime}
              </div>
              <span className={`state-pill state-pill--${countdownTone}`}>
                <span
                  className={`dot ${
                    countdownTone === "active"
                      ? "dot--pulse"
                      : countdownTone === "off"
                        ? "dot--off"
                        : "dot--idle"
                  }`}
                />
                {countdownLabel}
              </span>
              <div className="progress" aria-hidden="true">
                <div
                  className={`progress__fill progress__fill--${countdownTone}`}
                  style={{ width: `${Math.round(displayProgress * 100)}%` }}
                />
              </div>
            </div>
          </section>

          <section className="card timer-card" aria-label="ตั้งเวลาปิดอัตโนมัติ">
            <div className="card__head">
              <div>
                <h2>ตั้งเวลาปิดอัตโนมัติ</h2>
                <p className="card__hint">เมื่อไม่พบคนในห้อง</p>
              </div>
              <Toggle
                checked={state.timerEnabled}
                onChange={() => dispatch({ type: "toggleTimer" })}
                label="เปิด-ปิดโหมดตั้งเวลาอัตโนมัติ"
              />
            </div>

            <div className={`timer-body ${state.timerEnabled ? "" : "is-disabled"}`}>
              <div className="minutes-row">
                <div className="minutes-value">
                  <span>{state.timerMinutes}</span>
                  นาที
                </div>
                <div className="stepper">
                  <button
                    type="button"
                    onClick={() => dispatch({ type: "setMinutes", minutes: state.timerMinutes - 1 })}
                    disabled={state.timerMinutes <= MIN_MINUTES}
                    aria-label="ลดเวลาลง 1 นาที"
                  >
                    −
                  </button>
                  <button
                    type="button"
                    onClick={() => dispatch({ type: "setMinutes", minutes: state.timerMinutes + 1 })}
                    disabled={state.timerMinutes >= MAX_MINUTES}
                    aria-label="เพิ่มเวลาขึ้น 1 นาที"
                  >
                    +
                  </button>
                </div>
              </div>

              <input
                type="range"
                className="range"
                min={MIN_MINUTES}
                max={MAX_MINUTES}
                step={1}
                value={state.timerMinutes}
                onChange={(event) =>
                  dispatch({ type: "setMinutes", minutes: Number(event.target.value) })
                }
                style={{ "--pct": `${minutePct}%` } as CSSProperties}
                aria-label="จำนวนนาทีก่อนปิดแอร์อัตโนมัติ"
                disabled={!state.timerEnabled}
              />
              <div className="range-scale">
                <span>1 นาที</span>
                <span>60 นาที</span>
              </div>
            </div>
          </section>

          <section className="card command-card" aria-label="คำสั่งอุปกรณ์">
            <div className="command-head">
              <div>
                <span className="command-eyebrow">คำสั่ง</span>
                <h2>{room?.deviceName?.trim() || "พัดลม"}</h2>
                <p className="card__hint">ส่งคำสั่งผ่านบอร์ด Aura ทันที</p>
              </div>
              <span className={`board-badge ${boardOnline ? "is-online" : ""}`}>
                <span className={`dot ${boardOnline ? "dot--pulse" : "dot--idle"}`} />
                {boardOnline ? (transport === "ble" ? "บลูทูธ" : "เชื่อมต่อแล้ว") : "ยังไม่เชื่อมต่อ"}
              </span>
            </div>

            <div
              className="command-switch"
              role="group"
              aria-label="เลือกคำสั่งเปิดหรือปิดอุปกรณ์"
            >
              <button
                type="button"
                className={`cmd ${fanOn ? "cmd--active" : ""}`}
                onClick={() => handleFan(true)}
                aria-pressed={fanOn}
                aria-label="ส่งคำสั่งเปิดอุปกรณ์"
                disabled={pending === "fan" || !boardOnline}
              >
                <PowerIcon size={18} />
                <span className="cmd__label">เปิด</span>
                <span className="cmd__tag">ON</span>
              </button>
              <button
                type="button"
                className={`cmd ${!fanOn ? "cmd--active" : ""}`}
                onClick={() => handleFan(false)}
                aria-pressed={!fanOn}
                aria-label="ส่งคำสั่งปิดอุปกรณ์"
                disabled={pending === "fan" || !boardOnline}
              >
                <PowerIcon size={18} />
                <span className="cmd__label">ปิด</span>
                <span className="cmd__tag">OFF</span>
              </button>
            </div>

            <div className="command-status">
              <span className={`sig-status ${boardOnline ? "" : "is-missing"}`}>
                <b>บอร์ด</b> {boardOnline ? "เชื่อมต่อแล้ว" : "ยังไม่เชื่อมต่อ"}
              </span>
              <span className={`sig-status command-last ${fanOn ? "is-on" : ""}`}>
                <b>สถานะล่าสุด</b> {lastCommandLabel}
              </span>
            </div>
          </section>

          <section className="card light-card" aria-label="ปรับแต่งไฟ NeoPixel Ring">
            <div className="card__head">
              <div>
                <h2>ไฟ NeoPixel Ring</h2>
                <p className="card__hint">แสง Ambient ตามอารมณ์ของคุณ</p>
              </div>
              <span className="hex-chip">{state.color.toUpperCase()}</span>
            </div>

            <RingPreview color={state.color} brightness={state.brightness} />

            <div className="swatches" role="group" aria-label="เลือกสีไฟ">
              {PRESET_COLORS.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  className={`swatch ${state.color.toLowerCase() === preset.value.toLowerCase() ? "swatch--selected" : ""}`}
                  style={{ background: preset.value }}
                  onClick={() => dispatch({ type: "setColor", color: preset.value })}
                  aria-label={`เลือกสี${preset.name}`}
                  aria-pressed={state.color.toLowerCase() === preset.value.toLowerCase()}
                />
              ))}
              <label className="swatch swatch--custom" aria-label="เลือกสีกำหนดเอง">
                <input
                  type="color"
                  value={state.color}
                  onChange={(event) => dispatch({ type: "setColor", color: event.target.value })}
                />
                <span aria-hidden="true">+</span>
              </label>
            </div>

            <div className="brightness">
              <div className="brightness__head">
                <span>ความสว่าง</span>
                <span className="brightness__value">{state.brightness}%</span>
              </div>
              <input
                type="range"
                className="range range--light"
                min={0}
                max={100}
                step={1}
                value={state.brightness}
                onChange={(event) =>
                  dispatch({ type: "setBrightness", brightness: Number(event.target.value) })
                }
                style={
                  {
                    "--pct": `${state.brightness}%`,
                    "--range-color": state.color,
                  } as CSSProperties
                }
                aria-label="ปรับความสว่างไฟ NeoPixel"
              />
            </div>
          </section>
        </main>
      </div>

      {addDeviceOpen && (
        <AddDeviceModal
          initialName={room?.deviceName ?? ""}
          onClose={() => setAddDeviceOpen(false)}
          onSave={(name) => {
            if (roomId) setDeviceName(roomId, name);
            setAddDeviceOpen(false);
            showToast(`บันทึก ${name} แล้ว`);
          }}
        />
      )}

      <BottomNav />
    </div>
  );
}

import { useEffect, useState } from "react";
import { useAuraDevice } from "../hooks/useAuraDevice";
import { useToast } from "./Toast";

type Props = {
  initialName: string;
  onClose: () => void;
  onSave: (name: string) => void;
};

export default function AddDeviceModal({ initialName, onClose, onSave }: Props) {
  const { row, isOnline, pending, learned, clearLearned, setLearnMode } = useAuraDevice();
  const { showToast } = useToast();
  const [name, setName] = useState(initialName);
  const [error, setError] = useState("");
  const [learnedOn, setLearnedOn] = useState(false);
  const [learnedOff, setLearnedOff] = useState(false);

  const learnMode = row?.learn_mode ?? "none";
  const learning = learnMode === "on" || learnMode === "off";
  const online = isOnline;
  const busy = pending !== null;

  useEffect(() => {
    if (!learned) return;
    if (learned.kind === "on") setLearnedOn(true);
    else setLearnedOff(true);
    showToast("รับสัญญาณสำเร็จแล้ว");
    clearLearned();
  }, [learned, clearLearned, showToast]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") void handleCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startLearn = async (mode: "on" | "off") => {
    if (busy) return;
    setError("");
    if (mode === "on") setLearnedOn(false);
    else setLearnedOff(false);
    const ok = await setLearnMode(mode);
    if (!ok) setError("ส่งคำสั่งไปที่บอร์ดไม่สำเร็จ — ตรวจสอบการเชื่อมต่ออีกครั้ง");
  };

  const handleCancel = async () => {
    await setLearnMode("none");
    onClose();
  };

  const handleSave = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError("กรุณาตั้งชื่ออุปกรณ์ก่อนบันทึก");
      return;
    }
    setError("");
    const ok = await setLearnMode("none");
    if (!ok) {
      setError("ปิดโหมดรับสัญญาณไม่สำเร็จ — ลองบันทึกอีกครั้ง");
      return;
    }
    onSave(trimmed);
  };

  return (
    <div className="modal-overlay" role="presentation" onMouseDown={() => void handleCancel()}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-device-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2 id="add-device-title" className="modal-title">
          เพิ่มอุปกรณ์
        </h2>

        <label className="field modal-field">
          <span>ตั้งชื่ออุปกรณ์</span>
          <input
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="เช่น พัดลม, แอร์ห้องนอน"
            autoFocus
            maxLength={40}
          />
        </label>

        <div className="modal-learn">
          <div className="learn-actions">
            <button
              type="button"
              className="btn learn-btn learn-btn--on"
              onClick={() => startLearn("on")}
              disabled={busy || !online}
            >
              รอรับสัญญาณ เปิด
            </button>
            <button
              type="button"
              className="btn learn-btn learn-btn--off"
              onClick={() => startLearn("off")}
              disabled={busy || !online}
            >
              รอรับสัญญาณ ปิด
            </button>
          </div>

          {learning ? (
            <div className="learn-panel modal-waiting" role="status" aria-live="polite">
              <span className="learn-pulse" aria-hidden="true" />
              <p className="learn-title">
                กำลังรอรับสัญญาณ {learnMode === "on" ? "เปิด" : "ปิด"} — กดปุ่ม
                {learnMode === "on" ? "เปิด" : "ปิด"}บนรีโมตจ่อที่ตัวรับ IR
              </p>
            </div>
          ) : (
            <p className="modal-status" aria-live="polite">
              <span className={`dot ${online ? "dot--pulse" : "dot--idle"}`} aria-hidden="true" />
              {!row
                ? "กำลังอ่านสถานะบอร์ด..."
                : online
                  ? "ไม่ได้รอรับ · พร้อมรับสัญญาณ"
                  : "บอร์ดออฟไลน์ — เปิดเครื่องก่อนตั้งค่า"}
            </p>
          )}

          {(learnedOn || learnedOff) && (
            <div className="modal-success" role="status">
              {learnedOn && <span>✓ รับสัญญาณ เปิด สำเร็จ</span>}
              {learnedOff && <span>✓ รับสัญญาณ ปิด สำเร็จ</span>}
            </div>
          )}
        </div>

        {error && (
          <p className="field-error modal-error" role="alert">
            {error}
          </p>
        )}

        <div className="modal-actions">
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => void handleCancel()}
            disabled={busy}
          >
            ยกเลิก
          </button>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => void handleSave()}
            disabled={busy}
          >
            บันทึก
          </button>
        </div>
      </div>
    </div>
  );
}

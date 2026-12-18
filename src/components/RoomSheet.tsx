import { useEffect, useState, type FormEvent } from "react";
import { useRoom } from "../state/roomStore";
import { useToast } from "./Toast";
import { CloseIcon } from "./Icons";

export default function RoomSheet() {
  const { addRoomOpen, closeAddRoom, addRoom } = useRoom();
  const { showToast } = useToast();
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!addRoomOpen) return;
    setName("");
    setError("");
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeAddRoom();
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [addRoomOpen, closeAddRoom]);

  if (!addRoomOpen) return null;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setError("กรุณาตั้งชื่อห้อง");
      return;
    }
    addRoom(name);
    showToast(`เพิ่ม ${name.trim()} แล้ว`);
    closeAddRoom();
  };

  return (
    <div className="sheet-overlay" onMouseDown={closeAddRoom} role="presentation">
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label="เพิ่มห้อง"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="sheet__handle" />
        <div className="sheet__head">
          <h2>เพิ่มห้อง</h2>
          <button type="button" className="sheet__close" onClick={closeAddRoom} aria-label="ปิดหน้าต่างเพิ่มห้อง">
            <CloseIcon size={15} />
          </button>
        </div>

        <p className="sheet__hint">ตั้งชื่อห้องใหม่ แล้วห้องจะแสดงอยู่ในรายการหน้าแรก</p>

        <form className="device-form" onSubmit={handleSubmit} noValidate>
          <label className="field">
            <span>ชื่อห้อง</span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="เช่น ห้องนอน"
              maxLength={40}
              autoFocus
            />
          </label>

          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}

          <div className="sheet__actions">
            <button type="button" className="btn btn--ghost" onClick={closeAddRoom}>
              ยกเลิก
            </button>
            <button type="submit" className="btn btn--primary">
              เพิ่มห้อง
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

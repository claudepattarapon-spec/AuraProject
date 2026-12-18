import { useEffect, useState, type FormEvent } from "react";
import { saveUserRoomName } from "../lib/userRooms";
import { useProfile } from "../state/profileStore";
import { useRoom, type Room } from "../state/roomStore";
import { useToast } from "./Toast";

type Props = {
  room: Room;
  onClose: () => void;
};

export default function RenameRoomModal({ room, onClose }: Props) {
  const { email } = useProfile();
  const { setRoomName } = useRoom();
  const { showToast } = useToast();
  const [name, setName] = useState(room.name);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose, saving]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("กรุณากรอกชื่อห้อง");
      return;
    }
    if (trimmed === room.name) {
      onClose();
      return;
    }

    setError("");
    if (!email) {
      setRoomName(room.id, trimmed);
      showToast(`เปลี่ยนชื่อห้องเป็น ${trimmed} แล้ว`);
      onClose();
      return;
    }

    setSaving(true);
    try {
      await saveUserRoomName(email, room.id, trimmed);
      setRoomName(room.id, trimmed);
      showToast(`บันทึกชื่อห้อง ${trimmed} ลงบัญชีแล้ว`);
      onClose();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "บันทึกชื่อห้องลงฐานข้อมูลไม่สำเร็จ",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="modal-overlay"
      role="presentation"
      onMouseDown={() => {
        if (!saving) onClose();
      }}
    >
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rename-room-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2 id="rename-room-title" className="modal-title">
          แก้ไขชื่อห้อง
        </h2>
        <p className="sheet__hint modal-hint">
          {email
            ? `ชื่อห้องจะถูกบันทึกในบัญชี ${email}`
            : "เข้าสู่ระบบเพื่อบันทึกชื่อห้องไว้ในบัญชีของคุณ"}
        </p>

        <form onSubmit={handleSubmit} noValidate>
          <label className="field modal-field">
            <span>ชื่อห้อง</span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="เช่น ห้องนั่งเล่น"
              maxLength={40}
              autoFocus
            />
          </label>

          {error && (
            <p className="field-error modal-error" role="alert">
              {error}
            </p>
          )}

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn--ghost"
              onClick={onClose}
              disabled={saving}
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              className="btn btn--primary"
              disabled={saving}
            >
              {saving ? "กำลังบันทึก..." : "บันทึก"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

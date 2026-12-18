import { useEffect, useState } from "react";
import { deleteUserRoom } from "../lib/userRooms";
import { useProfile } from "../state/profileStore";
import { useRoom, type Room } from "../state/roomStore";
import { TrashIcon } from "./Icons";
import { useToast } from "./Toast";

type Props = {
  room: Room;
  onClose: () => void;
};

export default function DeleteRoomModal({ room, onClose }: Props) {
  const { email } = useProfile();
  const { deleteRoom } = useRoom();
  const { showToast } = useToast();
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !deleting) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose, deleting]);

  const handleDelete = async () => {
    setError("");
    setDeleting(true);
    try {
      if (email) {
        const result = await deleteUserRoom(email, room.id);
        deleteRoom(room.id);
        showToast(
          result === "deleted"
            ? `ลบห้อง ${room.name} แล้ว`
            : `ลบห้อง ${room.name} ออกจากบัญชีแล้ว`,
        );
      } else {
        deleteRoom(room.id);
        showToast(`ลบห้อง ${room.name} แล้ว`);
      }
      onClose();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "ลบห้องไม่สำเร็จ กรุณาลองอีกครั้ง",
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="modal-overlay"
      role="presentation"
      onMouseDown={() => {
        if (!deleting) onClose();
      }}
    >
      <div
        className="modal-card delete-modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-room-title"
        aria-describedby="delete-room-text"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2 id="delete-room-title" className="modal-title">
          ลบห้อง
        </h2>

        <div className="delete-warning">
          <span className="delete-warning__icon" aria-hidden="true">
            <TrashIcon size={20} />
          </span>
          <div>
            <p id="delete-room-text" className="delete-warning__text">
              ต้องการลบห้อง <strong>{room.name}</strong> ใช่หรือไม่?
            </p>
            <p className="delete-warning__hint">
              {email
                ? "ห้องนี้จะถูกลบออกจากบัญชีของคุณ และจะไม่กลับมาเมื่อรีเฟรชหรือล็อคอินใหม่"
                : "ห้องนี้จะถูกลบออกจากเครื่องนี้"}
            </p>
          </div>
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
            onClick={onClose}
            disabled={deleting}
          >
            ยกเลิก
          </button>
          <button
            type="button"
            className="btn btn--danger"
            onClick={handleDelete}
            disabled={deleting}
          >
            {deleting ? "กำลังลบ..." : "ยืนยันการลบ"}
          </button>
        </div>
      </div>
    </div>
  );
}

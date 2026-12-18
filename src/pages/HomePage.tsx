import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Header from "../components/Header";
import BottomNav from "../components/BottomNav";
import DeleteRoomModal from "../components/DeleteRoomModal";
import RenameRoomModal from "../components/RenameRoomModal";
import WifiSetupModal from "../components/WifiSetupModal";
import {
  ArrowRightIcon,
  BluetoothIcon,
  DoorIcon,
  EditIcon,
  TrashIcon,
  WifiIcon,
} from "../components/Icons";
import { useToast } from "../components/Toast";
import { useAuraDevice } from "../hooks/useAuraDevice";
import { useRoom, type Room } from "../state/roomStore";
import { OFFLINE_MESSAGE, useConnection } from "../state/connectionStore";
import { claimDevice } from "../lib/supabase";

export default function HomePage() {
  const navigate = useNavigate();
  const { rooms } = useRoom();
  const { isConnected, connecting, connect, connectBle, bleSupported, mode, disconnect } =
    useConnection();
  const { row, isOnline, refresh, error: deviceError } = useAuraDevice();
  const { showToast } = useToast();
  const [error, setError] = useState("");
  const [justConnected, setJustConnected] = useState(false);
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [deletingRoom, setDeletingRoom] = useState<Room | null>(null);
  const [wifiOpen, setWifiOpen] = useState(false);
  const [needClaim, setNeedClaim] = useState(false);
  const [claimCode, setClaimCode] = useState("");
  const [claiming, setClaiming] = useState(false);

  const viaBle = mode === "ble";
  const boardOnline = isOnline;
  const showRooms = isConnected && boardOnline;
  const checking = isConnected && !row && !deviceError;

  useEffect(() => {
    if (isConnected && row && !isOnline && !justConnected) {
      disconnect();
      setError(OFFLINE_MESSAGE);
    }
  }, [isConnected, row, isOnline, justConnected, disconnect]);

  useEffect(() => {
    if (isOnline) setJustConnected(false);
  }, [isOnline]);

  const handleConnect = async () => {
    if (connecting) return;
    setError("");
    setJustConnected(true);
    const result = await connect();
    if (result.ok) {
      await refresh();
      setJustConnected(false);
      showToast("เชื่อมต่อ Aura สำเร็จแล้ว");
      setNeedClaim(false);
    } else {
      setJustConnected(false);
      setNeedClaim(result.code === "NO_DEVICE");
      setError(result.message);
    }
  };

  const handleClaim = async () => {
    const code = claimCode.trim();
    if (!code || claiming) return;
    setClaiming(true);
    setError("");
    try {
      await claimDevice(code);
      setClaimCode("");
      showToast("ผูกบอร์ดกับบัญชีแล้ว");
      await handleConnect();
    } catch (err) {
      setError(err instanceof Error ? err.message : "ผูกบอร์ดไม่สำเร็จ");
    } finally {
      setClaiming(false);
    }
  };

  const handleConnectBle = async () => {
    if (connecting) return;
    setError("");
    const result = await connectBle();
    if (result.ok) {
      showToast("เชื่อมต่อ Aura ผ่านบลูทูธแล้ว");
    } else if (!result.cancelled) {
      setError(result.message);
    }
  };

  return (
    <div className="page">
      <div className="screen">
        <Header connected={showRooms} />

        <div className="band">
          <span>Room</span>
          <span className="band__meta">
            {showRooms
              ? `${viaBle ? "บลูทูธ · " : ""}${rooms.length} ห้อง`
              : isConnected && checking
                ? "กำลังตรวจสอบบอร์ด"
                : "ยังไม่เชื่อมต่อ"}
          </span>
        </div>

        <main className="page__body home-body">
          <div className="dashed-panel">
            {showRooms ? (
              <>
                <div className="room-list">
                  {rooms.map((room) => (
                    <div key={room.id} className="room-card">
                      <button
                        type="button"
                        className="room-card__main"
                        onClick={() => navigate(`/room/${room.id}`)}
                        aria-label={`เปิดรายละเอียด ${room.name}`}
                      >
                        <span className="room-card__icon">
                          <DoorIcon size={22} />
                        </span>
                        <span className="room-card__text">
                          <span className="room-card__title">{room.name}</span>
                          <span className="room-card__sub">สถานะ : บอร์ดออนไลน์</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        className="room-card__edit"
                        onClick={() => setEditingRoom(room)}
                        aria-label={`แก้ไขชื่อ ${room.name}`}
                        title="แก้ไขชื่อห้อง"
                      >
                        <EditIcon size={16} />
                      </button>
                      <button
                        type="button"
                        className="room-card__delete"
                        onClick={() => setDeletingRoom(room)}
                        aria-label={`ลบห้อง ${room.name}`}
                        title="ลบห้อง"
                      >
                        <TrashIcon size={16} />
                      </button>
                      <button
                        type="button"
                        className="room-card__arrow"
                        onClick={() => navigate(`/room/${room.id}`)}
                        aria-label={`เปิดรายละเอียด ${room.name}`}
                        tabIndex={-1}
                      >
                        <ArrowRightIcon size={18} />
                      </button>
                    </div>
                  ))}
                </div>

                {viaBle && (
                  <button
                    type="button"
                    className="btn btn--ghost wifi-setup-btn"
                    onClick={() => setWifiOpen(true)}
                  >
                    <WifiIcon size={16} />
                    ตั้งค่า Wi-Fi ให้บอร์ด
                  </button>
                )}

                <p className="panel-hint">
                  {rooms.length === 0
                    ? "ยังไม่มีห้อง กด + เพื่อเพิ่มห้องใหม่"
                    : "แตะการ์ดห้องเพื่อควบคุมอุปกรณ์"}
                </p>
              </>
            ) : checking ? (
              <div className="connect-empty" aria-live="polite">
                <span className="connect-icon" aria-hidden="true">
                  <span className="btn-spinner" />
                </span>
                <h2 className="connect-title">กำลังตรวจสอบสถานะบอร์ด</h2>
                <p className="connect-text">รอสักครู่ ระบบกำลังอ่านสถานะจาก Aura</p>
              </div>
            ) : (
              <div className="connect-empty">
                <span className="connect-icon" aria-hidden="true">
                  <WifiIcon size={26} />
                </span>
                <h2 className="connect-title">ยังไม่พบ Aura ของคุณ</h2>
                <p className="connect-text">
                  เปิดเครื่อง Aura และกดปุ่มเชื่อมต่อเพื่อซิงก์กับระบบคลาวด์
                </p>
                {error && (
                  <p className="connect-fail" role="alert">
                    {error}
                  </p>
                )}
                {needClaim && (
                  <div className="claim-box">
                    <input
                      type="text"
                      value={claimCode}
                      onChange={(event) => setClaimCode(event.target.value)}
                      placeholder="รหัสจับคู่บอร์ด"
                      autoCapitalize="none"
                      autoComplete="off"
                      spellCheck={false}
                      maxLength={24}
                      aria-label="รหัสจับคู่บอร์ด"
                    />
                    <button
                      type="button"
                      className="btn btn--primary"
                      onClick={() => void handleClaim()}
                      disabled={claiming || !claimCode.trim()}
                    >
                      {claiming ? "กำลังผูก..." : "ผูกบอร์ด"}
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  className="btn btn--primary connect-btn"
                  onClick={handleConnect}
                  disabled={connecting}
                >
                  {connecting ? (
                    <>
                      <span className="btn-spinner" aria-hidden="true" />
                      กำลังเชื่อมต่อ...
                    </>
                  ) : (
                    "เชื่อมต่อ"
                  )}
                </button>
                <button
                  type="button"
                  className="btn btn--ghost connect-btn connect-btn--ble"
                  onClick={handleConnectBle}
                  disabled={connecting || !bleSupported}
                >
                  <BluetoothIcon size={16} />
                  เชื่อมต่อด้วยบลูทูธ
                </button>
                {!bleSupported && (
                  <p className="connect-hint">
                    บลูทูธใช้ได้บน Chrome/Edge (Android, คอมพิวเตอร์) ผ่าน HTTPS — iOS ไม่รองรับ
                  </p>
                )}
              </div>
            )}
          </div>
        </main>
      </div>

      <BottomNav />

      {editingRoom && (
        <RenameRoomModal
          room={editingRoom}
          onClose={() => setEditingRoom(null)}
        />
      )}

      {wifiOpen && <WifiSetupModal onClose={() => setWifiOpen(false)} />}

      {deletingRoom && (
        <DeleteRoomModal
          room={deletingRoom}
          onClose={() => setDeletingRoom(null)}
        />
      )}
    </div>
  );
}

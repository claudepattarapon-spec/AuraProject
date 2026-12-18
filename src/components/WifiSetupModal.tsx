import { useEffect, useState } from "react";
import { bleClearWifi, bleSetWifi, useBle } from "../lib/ble";
import { useToast } from "./Toast";

const SSID_KEY = "aura.wifi.ssid";

function readSsid() {
  try {
    return window.localStorage.getItem(SSID_KEY) ?? "";
  } catch {
    return "";
  }
}

/** ตั้งค่า Wi-Fi ให้บอร์ดผ่านบลูทูธ (บอร์ดเก็บไว้ในหน่วยความจำของตัวเอง) */
export default function WifiSetupModal({ onClose }: { onClose: () => void }) {
  const ble = useBle();
  const { showToast } = useToast();
  const [ssid, setSsid] = useState(readSsid);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const save = async () => {
    const name = ssid.trim();
    if (!name) {
      setError("กรุณากรอกชื่อ Wi-Fi");
      return;
    }
    if (name.includes(",")) {
      setError("ชื่อ Wi-Fi ห้ามมีเครื่องหมายจุลภาค (,)");
      return;
    }
    setError("");
    setBusy(true);
    try {
      window.localStorage.setItem(SSID_KEY, name);
    } catch {
      /* optional convenience only */
    }
    const ok = await bleSetWifi(name, password);
    setBusy(false);
    if (ok) showToast("ส่งค่า Wi-Fi ให้บอร์ดแล้ว");
    else setError("ส่งไม่สำเร็จ — ตรวจสอบการเชื่อมต่อบลูทูธ");
  };

  const clear = async () => {
    setBusy(true);
    const ok = await bleClearWifi();
    setBusy(false);
    if (ok) showToast("ล้างค่า Wi-Fi ในบอร์ดแล้ว");
    else setError("ส่งไม่สำเร็จ — ตรวจสอบการเชื่อมต่อบลูทูธ");
  };

  const statusText =
    ble.wifiState === "connected"
      ? `เชื่อมต่อ Wi-Fi แล้ว${ble.wifiIp ? ` · ${ble.wifiIp}` : ""}`
      : ble.wifiState === "connecting"
        ? "บอร์ดกำลังเชื่อมต่อ Wi-Fi..."
        : ble.wifiState === "cleared"
          ? "ล้างค่า Wi-Fi แล้ว"
          : "ยังไม่ทราบสถานะ Wi-Fi ของบอร์ด";

  return (
    <div className="modal-overlay" role="presentation" onMouseDown={onClose}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="wifi-setup-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2 id="wifi-setup-title" className="modal-title">
          ตั้งค่า Wi-Fi ให้บอร์ด
        </h2>

        <label className="field modal-field">
          <span>ชื่อ Wi-Fi (2.4 GHz)</span>
          <input
            type="text"
            value={ssid}
            onChange={(event) => setSsid(event.target.value)}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            placeholder="SSID"
            maxLength={32}
          />
        </label>

        <label className="field modal-field">
          <span>รหัสผ่าน</span>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="off"
            placeholder="รหัสผ่าน Wi-Fi"
            maxLength={63}
          />
        </label>

        <p className="modal-status" aria-live="polite">
          <span
            className={`dot ${ble.wifiState === "connected" ? "dot--pulse" : "dot--idle"}`}
            aria-hidden="true"
          />
          {statusText}
        </p>

        {error && (
          <p className="field-error modal-error" role="alert">
            {error}
          </p>
        )}

        <div className="modal-actions">
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            ปิด
          </button>
          <button type="button" className="btn btn--primary" onClick={() => void save()} disabled={busy}>
            บันทึกและเชื่อมต่อ
          </button>
        </div>

        <button type="button" className="connect-link wifi-clear" onClick={() => void clear()} disabled={busy}>
          ล้างค่า Wi-Fi ในบอร์ด
        </button>
      </div>
    </div>
  );
}

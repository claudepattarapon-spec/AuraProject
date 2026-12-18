import { useLocation } from "react-router-dom";
import { PlusIcon } from "./Icons";
import { useRoom } from "../state/roomStore";
import { useConnection } from "../state/connectionStore";
import { APP_VERSION } from "../lib/version";

export default function Header({ connected }: { connected?: boolean }) {
  const { openAddRoom } = useRoom();
  const { isConnected } = useConnection();
  const location = useLocation();
  const onHome = location.pathname === "/";
  const canAdd = connected ?? isConnected;

  return (
    <header className="app-header">
      <img className="logo" src={`${import.meta.env.BASE_URL}aura-logo.png`} alt="โลโก้ Aura" width={56} height={56} />
      <span className="brand">
        <span className="wordmark">Aura</span>
        <span className="app-version">v{APP_VERSION}</span>
      </span>
      {onHome && canAdd && (
        <button
          type="button"
          className="header__add"
          onClick={openAddRoom}
          aria-label="เพิ่มห้องใหม่"
          title="เพิ่มห้อง"
        >
          <PlusIcon size={16} />
        </button>
      )}
    </header>
  );
}

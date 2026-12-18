import { useLocation } from "react-router-dom";
import { PlusIcon } from "./Icons";
import AuraLogo from "./AuraLogo";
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
      <AuraLogo size={52} still className="logo-mark" />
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

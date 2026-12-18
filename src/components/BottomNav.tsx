import { useLocation, useNavigate } from "react-router-dom";
import { ChartIcon, HomeIcon, UserIcon } from "./Icons";

const tabs = [
  { id: "home", label: "หน้าแรก", path: "/", Icon: HomeIcon },
  { id: "stats", label: "สถิติ", path: "/stats", Icon: ChartIcon },
  { id: "profile", label: "โปรไฟล์", path: "/profile", Icon: UserIcon },
] as const;

export default function BottomNav() {
  const location = useLocation();
  const navigate = useNavigate();
  const onHomeFlow =
    location.pathname === "/" || location.pathname.startsWith("/room/");

  return (
    <nav
      className="bottom-nav"
      aria-label="เมนูหลัก"
      style={{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }}
    >
      {tabs.map(({ id, label, path, Icon }) => {
        const isActive = id === "home" ? onHomeFlow : location.pathname === path;

        return (
          <button
            key={id}
            type="button"
            className={`nav-item ${isActive ? "nav-item--active" : ""}`}
            onClick={() => navigate(path)}
            aria-label={label}
            aria-current={isActive ? "page" : undefined}
          >
            <Icon size={21} />
          </button>
        );
      })}
    </nav>
  );
}

import { useEffect } from "react";
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import HomePage from "./pages/HomePage";
import RoomPage from "./pages/RoomPage";
import StatsPage from "./pages/StatsPage";
import ProfilePage from "./pages/ProfilePage";
import { RoomProvider } from "./state/roomStore";
import { ProfileProvider, useProfile } from "./state/profileStore";
import { ConnectionProvider } from "./state/connectionStore";
import { ThemeProvider } from "./state/themeStore";
import { ToastProvider, useToast } from "./components/Toast";
import RoomSheet from "./components/RoomSheet";
import UserRoomSync from "./components/UserRoomSync";
import AuthGate from "./components/AuthGate";

function OAuthGate() {
  const { oauthEvent, dismissOAuthEvent } = useProfile();
  const { showToast } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    if (!oauthEvent) return;
    showToast(oauthEvent.message);
    navigate("/profile", { replace: true });
    dismissOAuthEvent();
  }, [oauthEvent, showToast, navigate, dismissOAuthEvent]);

  return null;
}

export default function App() {
  const location = useLocation();

  return (
    <ThemeProvider>
      <ToastProvider>
        <ConnectionProvider>
          <ProfileProvider>
            <AuthGate>
            <RoomProvider>
              <OAuthGate />
              <UserRoomSync />
              <div className="app-shell">
                <Routes location={location} key={location.pathname}>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/room/:roomId" element={<RoomPage />} />
                  <Route path="/stats" element={<StatsPage />} />
                  <Route path="/profile" element={<ProfilePage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </div>
              <RoomSheet />
            </RoomProvider>
            </AuthGate>
          </ProfileProvider>
        </ConnectionProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

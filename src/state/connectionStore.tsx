import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  NoDeviceError,
  NotSignedInError,
  fetchDeviceRow,
  isBoardOnline,
} from "../lib/supabase";
import { bleConnect, bleDisconnect, useBle, type BleResult } from "../lib/ble";

const STORAGE_KEY = "aura.connection.v1";

export const OFFLINE_MESSAGE =
  "บอร์ด Aura ยังไม่ออนไลน์ — กรุณาเปิดสวิตช์เครื่องแล้วกดเชื่อมต่ออีกครั้ง";

type ConnectResult =
  | { ok: true }
  | { ok: false; message: string; code?: "NO_DEVICE" | "NO_AUTH" };

export type ConnectionMode = "ble" | "cloud" | null;

type ConnectionContextValue = {
  isConnected: boolean;
  connecting: boolean;
  /** ช่องทางที่ใช้อยู่: บลูทูธตรง หรือคลาวด์ (Wi-Fi → Supabase) */
  mode: ConnectionMode;
  bleSupported: boolean;
  connect: () => Promise<ConnectResult>;
  connectBle: () => Promise<BleResult>;
  disconnect: () => void;
};

const ConnectionContext = createContext<ConnectionContextValue | null>(null);

function readPersisted() {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "connected";
  } catch {
    return false;
  }
}

export function ConnectionProvider({ children }: { children: ReactNode }) {
  const [cloudConnected, setCloudConnected] = useState(readPersisted);
  const [connecting, setConnecting] = useState(false);
  const ble = useBle();

  const bleConnected = ble.status === "connected";
  // บลูทูธมาก่อนคลาวด์: ต่อกันตรงๆ เร็วกว่าและไม่ต้องมีอินเทอร์เน็ต
  const mode: ConnectionMode = bleConnected ? "ble" : cloudConnected ? "cloud" : null;

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        cloudConnected ? "connected" : "disconnected",
      );
    } catch {
      /* storage can be unavailable; state still works in memory */
    }
  }, [cloudConnected]);

  const connect = useCallback(async (): Promise<ConnectResult> => {
    setConnecting(true);
    try {
      const row = await fetchDeviceRow();
      if (!isBoardOnline(row)) {
        return { ok: false, message: OFFLINE_MESSAGE };
      }
      setCloudConnected(true);
      return { ok: true };
    } catch (err) {
      if (err instanceof NotSignedInError) {
        return { ok: false, code: "NO_AUTH", message: err.message };
      }
      if (err instanceof NoDeviceError) {
        return { ok: false, code: "NO_DEVICE", message: err.message };
      }
      return {
        ok: false,
        message:
          err instanceof Error
            ? `เชื่อมต่อไม่สำเร็จ: ${err.message}`
            : "เชื่อมต่อไม่สำเร็จ กรุณาลองอีกครั้ง",
      };
    } finally {
      setConnecting(false);
    }
  }, []);

  const connectBle = useCallback(async (): Promise<BleResult> => bleConnect(), []);

  const disconnect = useCallback(() => {
    setCloudConnected(false);
    bleDisconnect();
  }, []);

  const value = useMemo<ConnectionContextValue>(
    () => ({
      isConnected: mode !== null,
      connecting: connecting || ble.status === "connecting",
      mode,
      bleSupported: ble.supported,
      connect,
      connectBle,
      disconnect,
    }),
    [mode, connecting, ble.status, ble.supported, connect, connectBle, disconnect],
  );

  return (
    <ConnectionContext.Provider value={value}>
      {children}
    </ConnectionContext.Provider>
  );
}

export function useConnection() {
  const ctx = useContext(ConnectionContext);
  if (!ctx) throw new Error("useConnection must be used inside ConnectionProvider");
  return ctx;
}

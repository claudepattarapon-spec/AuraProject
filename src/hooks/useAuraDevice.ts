import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { bleClearLearned, bleMarkLearn, bleSend, useBle } from "../lib/ble";
import {
  fetchDeviceRow,
  isBoardOnline,
  updateDeviceRow,
  type AuraDeviceRow,
  type LearnMode,
} from "../lib/supabase";

const POLL_MS = 1500;
let lastOfflineReset = 0;

export type LearnedEvent = {
  kind: "on" | "off";
  at: number;
};

export function useAuraDevice() {
  const ble = useBle();
  const bleActive = ble.status === "connected";
  const [cloudRow, setRow] = useState<AuraDeviceRow | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<"learn" | "fan" | null>(null);
  const [cloudLearned, setLearned] = useState<LearnedEvent | null>(null);
  const [syncedAt, setSyncedAt] = useState<number | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const previous = useRef<AuraDeviceRow | null>(null);
  const resettingOffline = useRef(false);

  const applyRow = useCallback((next: AuraDeviceRow) => {
    const prev = previous.current;
    if (
      prev &&
      (prev.learn_mode === "on" || prev.learn_mode === "off") &&
      next.learn_mode === "none" &&
      (next.last_command === "LEARNED_ON" || next.last_command === "LEARNED_OFF")
    ) {
      setLearned({
        kind: next.last_command === "LEARNED_ON" ? "on" : "off",
        at: Date.now(),
      });
    }
    previous.current = next;
    setRow(next);
    setSyncedAt(Date.now());
    setError("");
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const row = cloudRow;
  const isOnline = isBoardOnline(row, nowTick);

  useEffect(() => {
    if (bleActive) return;
    if (!row) return;
    if (!row.online || isBoardOnline(row, nowTick)) {
      resettingOffline.current = false;
      return;
    }
    if (resettingOffline.current || Date.now() - lastOfflineReset < 3000) return;
    resettingOffline.current = true;
    lastOfflineReset = Date.now();
    updateDeviceRow({ online: false })
      .then(applyRow)
      .catch(() => {
        resettingOffline.current = false;
        lastOfflineReset = 0;
      });
  }, [bleActive, row, nowTick, applyRow]);

  useEffect(() => {
    // ต่อบลูทูธอยู่ → ไม่ต้องโพล Supabase
    if (bleActive) return;
    let stopped = false;
    let controller: AbortController | null = null;

    const load = async () => {
      controller?.abort();
      controller = new AbortController();
      try {
        const next = await fetchDeviceRow(controller.signal);
        if (!stopped) applyRow(next);
      } catch (err) {
        if (stopped || (err instanceof DOMException && err.name === "AbortError")) return;
        setError(err instanceof Error ? err.message : "เชื่อมต่ออุปกรณ์ไม่ได้");
      }
    };

    load();
    const timer = window.setInterval(load, POLL_MS);
    return () => {
      stopped = true;
      controller?.abort();
      window.clearInterval(timer);
    };
  }, [applyRow, bleActive]);

  const setLearnMode = useCallback(
    async (mode: LearnMode) => {
      if (bleActive) {
        setPending("learn");
        try {
          const ok = await bleSend(
            mode === "on" ? "LEARN_ON" : mode === "off" ? "LEARN_OFF" : "LEARN_NONE",
          );
          if (ok) bleMarkLearn(mode);
          else setError("ส่งคำสั่งไม่สำเร็จ");
          return ok;
        } finally {
          setPending(null);
        }
      }
      setPending("learn");
      try {
        const next = await updateDeviceRow({ learn_mode: mode });
        applyRow(next);
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : "ส่งคำสั่งไม่สำเร็จ");
        return false;
      } finally {
        setPending(null);
      }
    },
    [applyRow, bleActive],
  );

  const setFan = useCallback(
    async (on: boolean) => {
      if (bleActive) {
        setPending("fan");
        try {
          const ok = await bleSend(on ? "ON" : "OFF");
          if (!ok) setError("ส่งคำสั่งไม่สำเร็จ");
          return ok;
        } finally {
          setPending(null);
        }
      }
      setPending("fan");
      try {
        const next = await updateDeviceRow({ fan_on: on, fan_trigger: true });
        applyRow(next);
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : "ส่งคำสั่งไม่สำเร็จ");
        return false;
      } finally {
        setPending(null);
      }
    },
    [applyRow, bleActive],
  );

  const refresh = useCallback(async () => {
    if (bleActive) return true;
    try {
      const next = await fetchDeviceRow();
      applyRow(next);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "เชื่อมต่ออุปกรณ์ไม่ได้");
      return false;
    }
  }, [applyRow, bleActive]);

  const clearLearned = useCallback(() => {
    setLearned(null);
    bleClearLearned();
  }, []);

  // แถวสมมติจากสถานะบลูทูธ ให้หน้าจอเดิมใช้ต่อได้โดยไม่ต้องแก้
  const bleRow = useMemo<AuraDeviceRow | null>(
    () =>
      bleActive
        ? {
            id: 1,
            online: true,
            last_command: ble.lastCommand,
            learn_mode: ble.learnMode,
            fan_on: ble.fanOn,
            fan_trigger: false,
            presence_detected: false,
            updated_at: null,
          }
        : null,
    [bleActive, ble.lastCommand, ble.learnMode, ble.fanOn],
  );

  return {
    transport: bleActive ? ("ble" as const) : ("cloud" as const),
    row: bleActive ? bleRow : row,
    isOnline: bleActive ? true : isOnline,
    syncedAt,
    error,
    pending,
    learned: bleActive ? ble.learned : cloudLearned,
    clearLearned,
    refresh,
    setLearnMode,
    setFan,
  };
}

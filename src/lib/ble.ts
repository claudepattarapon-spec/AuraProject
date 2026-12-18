/**
 * Web Bluetooth transport for the Aura board (ESP32-C6, NimBLE GATT server).
 * One module-level store so every component/hook sees the same connection.
 *
 * Commands (write to CMD):  ON, OFF, LEARN_ON, LEARN_OFF, LEARN_NONE,
 *                           WIFI:<ssid>,<password>, CLEAR_WIFI
 * Notifications (STA):      OK:ON, OK:OFF, LEARN:ON, LEARN:OFF, LEARN:NONE,
 *                           LEARNED_ON, LEARNED_OFF, ERR:NO_CODE,
 *                           WIFI:CONNECTING, WIFI:OK <ip>, WIFI:CLEARED
 */
import { useSyncExternalStore } from "react";

export const BLE_SERVICE = "6e400001-b5a3-f393-e0a9-e50e24dcca9e";
export const BLE_CMD = "6e400002-b5a3-f393-e0a9-e50e24dcca9e";
export const BLE_STATUS = "6e400003-b5a3-f393-e0a9-e50e24dcca9e";

export type BleStatus = "idle" | "connecting" | "connected";
export type BleLearnMode = "on" | "off" | "none";

export type BleState = {
  supported: boolean;
  status: BleStatus;
  deviceName: string;
  fanOn: boolean;
  learnMode: BleLearnMode;
  lastCommand: string | null;
  wifiState: "unknown" | "connecting" | "connected" | "cleared";
  wifiIp: string | null;
  learned: { kind: "on" | "off"; at: number } | null;
};

const supported =
  typeof navigator !== "undefined" && "bluetooth" in navigator && window.isSecureContext;

let state: BleState = {
  supported,
  status: "idle",
  deviceName: "",
  fanOn: false,
  learnMode: "none",
  lastCommand: null,
  wifiState: "unknown",
  wifiIp: null,
  learned: null,
};

const listeners = new Set<() => void>();
let device: BluetoothDevice | null = null;
let cmdChar: BluetoothRemoteGATTCharacteristic | null = null;
let statusChar: BluetoothRemoteGATTCharacteristic | null = null;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function setState(patch: Partial<BleState>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useBle(): BleState {
  return useSyncExternalStore(subscribe, () => state, () => state);
}

export function getBleState(): BleState {
  return state;
}

function handleNotification(event: Event) {
  const target = event.target as BluetoothRemoteGATTCharacteristic;
  if (!target.value) return;
  const message = decoder.decode(target.value).trim();

  switch (message) {
    case "OK:ON":
      setState({ fanOn: true, lastCommand: "ON" });
      return;
    case "OK:OFF":
      setState({ fanOn: false, lastCommand: "OFF" });
      return;
    case "LEARN:ON":
      setState({ learnMode: "on" });
      return;
    case "LEARN:OFF":
      setState({ learnMode: "off" });
      return;
    case "LEARN:NONE":
      setState({ learnMode: "none" });
      return;
    case "LEARNED_ON":
      setState({
        learnMode: "none",
        lastCommand: "LEARNED_ON",
        learned: { kind: "on", at: Date.now() },
      });
      return;
    case "LEARNED_OFF":
      setState({
        learnMode: "none",
        lastCommand: "LEARNED_OFF",
        learned: { kind: "off", at: Date.now() },
      });
      return;
    case "ERR:NO_CODE":
      setState({ lastCommand: "NO_CODE" });
      return;
    case "WIFI:CONNECTING":
      setState({ wifiState: "connecting", wifiIp: null });
      return;
    case "WIFI:CLEARED":
      setState({ wifiState: "cleared", wifiIp: null });
      return;
    default:
      if (message.startsWith("WIFI:OK")) {
        setState({
          wifiState: "connected",
          wifiIp: message.slice(7).trim() || null,
        });
      }
  }
}

function handleDisconnected() {
  cmdChar = null;
  statusChar = null;
  setState({
    status: "idle",
    learnMode: "none",
    wifiState: "unknown",
    wifiIp: null,
  });
}

export type BleResult = { ok: true } | { ok: false; message: string; cancelled?: boolean };

export async function bleConnect(): Promise<BleResult> {
  if (!supported) {
    return {
      ok: false,
      message: "เบราว์เซอร์นี้ไม่รองรับบลูทูธ — ใช้ Chrome/Edge บน Android หรือคอมพิวเตอร์ (iOS ไม่รองรับ)",
    };
  }
  if (state.status === "connecting") return { ok: false, message: "กำลังเชื่อมต่ออยู่" };

  setState({ status: "connecting" });
  try {
    device = await navigator.bluetooth.requestDevice({
      filters: [{ services: [BLE_SERVICE] }, { namePrefix: "Aura" }],
      optionalServices: [BLE_SERVICE],
    });
    device.addEventListener("gattserverdisconnected", handleDisconnected);

    const server = await device.gatt!.connect();
    const service = await server.getPrimaryService(BLE_SERVICE);
    cmdChar = await service.getCharacteristic(BLE_CMD);
    statusChar = await service.getCharacteristic(BLE_STATUS);
    statusChar.addEventListener("characteristicvaluechanged", handleNotification);
    await statusChar.startNotifications();

    setState({
      status: "connected",
      deviceName: device.name || "Aura",
      learnMode: "none",
      learned: null,
    });
    return { ok: true };
  } catch (error) {
    setState({ status: "idle" });
    if (error instanceof DOMException && error.name === "NotFoundError") {
      return { ok: false, cancelled: true, message: "ยกเลิกการเลือกอุปกรณ์" };
    }
    return {
      ok: false,
      message:
        error instanceof Error
          ? `เชื่อมต่อบลูทูธไม่สำเร็จ: ${error.message}`
          : "เชื่อมต่อบลูทูธไม่สำเร็จ",
    };
  }
}

export function bleDisconnect() {
  if (device?.gatt?.connected) device.gatt.disconnect();
  else handleDisconnected();
}

export async function bleSend(command: string): Promise<boolean> {
  if (!cmdChar || state.status !== "connected") return false;
  try {
    await cmdChar.writeValueWithResponse(encoder.encode(command));
    return true;
  } catch {
    return false;
  }
}

/** Optimistic local update for commands the board only acknowledges later. */
export function bleMarkLearn(mode: BleLearnMode) {
  setState({ learnMode: mode });
}

export function bleClearLearned() {
  if (state.learned) setState({ learned: null });
}

export function bleSetWifi(ssid: string, password: string): Promise<boolean> {
  setState({ wifiState: "connecting", wifiIp: null });
  return bleSend(`WIFI:${ssid},${password}`);
}

export function bleClearWifi(): Promise<boolean> {
  return bleSend("CLEAR_WIFI");
}

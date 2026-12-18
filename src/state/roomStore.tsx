import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  clamp,
  formatTime,
  initialRoomState,
  isCountingDown,
  MAX_MINUTES,
  MIN_MINUTES,
  reducer,
  type Action,
  type RoomState,
} from "./roomReducer";

export { formatTime, MAX_MINUTES, MIN_MINUTES };

export type Room = { id: string; name: string; deviceName?: string };

export type AcEvent = {
  id: string;
  roomId: string;
  deviceName: string;
  action: "on" | "off";
  source: "manual" | "auto";
  at: number;
};

export type EventInput = {
  roomId: string;
  deviceName: string;
  action: "on" | "off";
  source: "manual" | "auto";
};

const STORAGE_KEY = "aura.rooms.v3";
const DEFAULT_ROOM: Room = { id: "room-1", name: "Room 1" };
const MAX_EVENTS = 500;

type Persisted = { rooms: Room[]; states: Record<string, RoomState>; events: AcEvent[] };

function normalizeState(value: Partial<RoomState> | undefined): RoomState {
  const minutes = clamp(
    Math.round(Number(value?.timerMinutes) || initialRoomState.timerMinutes),
    MIN_MINUTES,
    MAX_MINUTES,
  );
  return {
    acOn: typeof value?.acOn === "boolean" ? value.acOn : initialRoomState.acOn,
    occupancy:
      typeof value?.occupancy === "boolean"
        ? value.occupancy
        : initialRoomState.occupancy,
    timerEnabled:
      typeof value?.timerEnabled === "boolean"
        ? value.timerEnabled
        : initialRoomState.timerEnabled,
    timerMinutes: minutes,
    remaining:
      typeof value?.remaining === "number" && Number.isFinite(value.remaining)
        ? clamp(Math.round(value.remaining), 0, minutes * 60)
        : minutes * 60,
    color: /^#[0-9a-f]{6}$/i.test(value?.color ?? "")
      ? (value!.color as string)
      : initialRoomState.color,
    brightness: clamp(
      Math.round(Number(value?.brightness ?? initialRoomState.brightness)),
      0,
      100,
    ),
  };
}

function isEvent(value: unknown): value is AcEvent {
  const event = value as Partial<AcEvent> | null;
  return (
    Boolean(event) &&
    typeof event!.id === "string" &&
    typeof event!.roomId === "string" &&
    typeof event!.deviceName === "string" &&
    (event!.action === "on" || event!.action === "off") &&
    (event!.source === "manual" || event!.source === "auto") &&
    typeof event!.at === "number"
  );
}

function readPersisted(): Persisted {
  const fallback: Persisted = {
    rooms: [DEFAULT_ROOM],
    states: { [DEFAULT_ROOM.id]: initialRoomState },
    events: [],
  };
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const saved = JSON.parse(raw) as Partial<Persisted>;
    const rooms = Array.isArray(saved.rooms)
      ? saved.rooms
          .filter(
            (room): room is Room =>
              Boolean(room) &&
              typeof room.id === "string" &&
              typeof room.name === "string",
          )
          .map((room) => ({
            id: room.id,
            name: room.name,
            deviceName:
              typeof room.deviceName === "string" && room.deviceName.trim()
                ? room.deviceName.trim()
                : undefined,
          }))
      : [];
    // An empty saved list is valid: the user may have deleted every room.
    // Only a missing/invalid rooms field falls back to the default room.
    if (!Array.isArray(saved.rooms)) return fallback;
    const states: Record<string, RoomState> = {};
    for (const room of rooms) {
      states[room.id] = normalizeState(saved.states?.[room.id]);
    }
    const events = Array.isArray(saved.events)
      ? saved.events.filter(isEvent).slice(0, MAX_EVENTS)
      : [];
    return { rooms, states, events };
  } catch {
    return fallback;
  }
}

function createId(prefix: string) {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}`;
}

type RoomContextValue = {
  rooms: Room[];
  states: Record<string, RoomState>;
  events: AcEvent[];
  addRoom: (name: string) => string;
  setRoomName: (roomId: string, name: string) => void;
  deleteRoom: (roomId: string) => void;
  applyRemoteRooms: (items: { roomKey: string; roomName: string }[]) => void;
  setDeviceName: (roomId: string, deviceName: string) => void;
  dispatchRoom: (roomId: string, action: Action) => void;
  recordEvent: (input: EventInput) => void;
  addRoomOpen: boolean;
  openAddRoom: () => void;
  closeAddRoom: () => void;
};

const RoomContext = createContext<RoomContextValue | null>(null);

export function RoomProvider({ children }: { children: ReactNode }) {
  const initial = useMemo(readPersisted, []);
  const [rooms, setRooms] = useState<Room[]>(initial.rooms);
  const [states, setStates] = useState<Record<string, RoomState>>(initial.states);
  const [events, setEvents] = useState<AcEvent[]>(initial.events);
  const [addRoomOpen, setAddRoomOpen] = useState(false);

  const statesRef = useRef(states);
  const deviceByRoom = useRef<Record<string, string>>({});

  useEffect(() => {
    statesRef.current = states;
  }, [states]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ rooms, states, events }),
      );
    } catch {
      /* storage can be unavailable; state still works in memory */
    }
  }, [rooms, states, events]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const current = statesRef.current;
      const next: Record<string, RoomState> = {};
      const autoOffRooms: string[] = [];
      let changed = false;

      for (const [roomId, roomState] of Object.entries(current)) {
        if (isCountingDown(roomState)) {
          const nextState = reducer(roomState, { type: "tick" });
          next[roomId] = nextState;
          changed = true;
          if (roomState.acOn && !nextState.acOn) autoOffRooms.push(roomId);
        } else {
          next[roomId] = roomState;
        }
      }

      if (changed) {
        statesRef.current = next;
        setStates(next);
      }

      if (autoOffRooms.length > 0) {
        const at = Date.now();
        setEvents((prev) =>
          [
            ...autoOffRooms.map((roomId) => ({
              id: createId("evt"),
              roomId,
              deviceName: deviceByRoom.current[roomId] ?? "อุปกรณ์ในห้อง",
              action: "off" as const,
              source: "auto" as const,
              at,
            })),
            ...prev,
          ].slice(0, MAX_EVENTS),
        );
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, []);

  const addRoom = useCallback((name: string) => {
    const room: Room = { id: createId("room"), name: name.trim() };
    setRooms((current) => [...current, room]);
    setStates((current) => ({ ...current, [room.id]: initialRoomState }));
    return room.id;
  }, []);

  const setRoomName = useCallback((roomId: string, name: string) => {
    const nextName = name.trim();
    if (!nextName) return;
    setRooms((current) =>
      current.map((room) =>
        room.id === roomId ? { ...room, name: nextName } : room,
      ),
    );
  }, []);

  const deleteRoom = useCallback((roomId: string) => {
    setRooms((current) => current.filter((room) => room.id !== roomId));
    setStates((current) => {
      if (!(roomId in current)) return current;
      const next = { ...current };
      delete next[roomId];
      return next;
    });
  }, []);

  const applyRemoteRooms = useCallback(
    (items: { roomKey: string; roomName: string }[]) => {
      const valid = items.filter(
        (item) => item.roomKey.trim() && item.roomName.trim(),
      );
      if (valid.length === 0) return;
      setRooms((current) => {
        const next = [...current];
        for (const item of valid) {
          const index = next.findIndex((room) => room.id === item.roomKey);
          if (index >= 0) {
            next[index] = { ...next[index], name: item.roomName.trim() };
          } else {
            next.push({ id: item.roomKey, name: item.roomName.trim() });
          }
        }
        return next;
      });
      setStates((current) => {
        const next = { ...current };
        for (const item of valid) {
          if (!next[item.roomKey]) next[item.roomKey] = initialRoomState;
        }
        return next;
      });
    },
    [],
  );

  const setDeviceName = useCallback((roomId: string, deviceName: string) => {
    setRooms((current) =>
      current.map((room) =>
        room.id === roomId ? { ...room, deviceName: deviceName.trim() } : room,
      ),
    );
  }, []);

  const dispatchRoom = useCallback((roomId: string, action: Action) => {
    setStates((current) => ({
      ...current,
      [roomId]: reducer(current[roomId] ?? initialRoomState, action),
    }));
  }, []);

  const recordEvent = useCallback((input: EventInput) => {
    deviceByRoom.current[input.roomId] = input.deviceName;
    const event: AcEvent = {
      ...input,
      id: createId("evt"),
      at: Date.now(),
    };
    setEvents((prev) => [event, ...prev].slice(0, MAX_EVENTS));
  }, []);

  const openAddRoom = useCallback(() => setAddRoomOpen(true), []);
  const closeAddRoom = useCallback(() => setAddRoomOpen(false), []);

  const value = useMemo<RoomContextValue>(
    () => ({
      rooms,
      states,
      events,
      addRoom,
      setRoomName,
      deleteRoom,
      applyRemoteRooms,
      setDeviceName,
      dispatchRoom,
      recordEvent,
      addRoomOpen,
      openAddRoom,
      closeAddRoom,
    }),
    [
      rooms,
      states,
      events,
      addRoom,
      setRoomName,
      deleteRoom,
      applyRemoteRooms,
      setDeviceName,
      dispatchRoom,
      recordEvent,
      addRoomOpen,
      openAddRoom,
      closeAddRoom,
    ],
  );

  return <RoomContext.Provider value={value}>{children}</RoomContext.Provider>;
}

export function useRoom() {
  const ctx = useContext(RoomContext);
  if (!ctx) throw new Error("useRoom must be used inside RoomProvider");
  return ctx;
}

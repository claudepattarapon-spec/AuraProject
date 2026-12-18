export const MIN_MINUTES = 1;
export const MAX_MINUTES = 60;

export type RoomState = {
  acOn: boolean;
  occupancy: boolean;
  timerEnabled: boolean;
  timerMinutes: number;
  remaining: number;
  color: string;
  brightness: number;
};

export type Action =
  | { type: "toggleAc" }
  | { type: "setAc"; on: boolean }
  | { type: "toggleOccupancy" }
  | { type: "toggleTimer" }
  | { type: "setMinutes"; minutes: number }
  | { type: "setColor"; color: string }
  | { type: "setBrightness"; brightness: number }
  | { type: "tick" };

export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export const initialRoomState: RoomState = {
  acOn: false,
  occupancy: false,
  timerEnabled: true,
  timerMinutes: 10,
  remaining: 0,
  color: "#34D399",
  brightness: 70,
};

export function reducer(state: RoomState, action: Action): RoomState {
  switch (action.type) {
    case "toggleAc": {
      if (state.acOn) {
        return { ...state, acOn: false, remaining: 0 };
      }
      return { ...state, acOn: true, remaining: state.timerMinutes * 60 };
    }
    case "setAc": {
      if (action.on === state.acOn) return state;
      if (!action.on) {
        return { ...state, acOn: false, remaining: 0 };
      }
      return { ...state, acOn: true, remaining: state.timerMinutes * 60 };
    }
    case "toggleOccupancy":
      return {
        ...state,
        occupancy: !state.occupancy,
        remaining: state.timerMinutes * 60,
      };
    case "toggleTimer":
      return {
        ...state,
        timerEnabled: !state.timerEnabled,
        remaining: state.timerMinutes * 60,
      };
    case "setMinutes": {
      const minutes = clamp(Math.round(action.minutes), MIN_MINUTES, MAX_MINUTES);
      return { ...state, timerMinutes: minutes, remaining: minutes * 60 };
    }
    case "setColor":
      return { ...state, color: action.color };
    case "setBrightness":
      return { ...state, brightness: clamp(Math.round(action.brightness), 0, 100) };
    case "tick": {
      if (!state.acOn || !state.timerEnabled || state.occupancy) return state;
      if (state.remaining <= 0) return state;
      const remaining = state.remaining - 1;
      if (remaining <= 0) {
        return { ...state, remaining: 0, acOn: false };
      }
      return { ...state, remaining };
    }
    default:
      return state;
  }
}

export function isCountingDown(state: RoomState) {
  return state.acOn && state.timerEnabled && !state.occupancy && state.remaining > 0;
}

export function formatTime(totalSeconds: number) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

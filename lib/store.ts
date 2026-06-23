import { overlays } from "@/overlays/registry";

export interface OverlayState {
  id: string;
  enabled: boolean;
  offsetX: number;
  offsetY: number;
}

export interface KeybindMap {
  [key: string]: string;
}

export interface InputOverlayEntry {
  enabled: boolean;
  props: Record<string, any>;
}

export interface InputOverlayConfig {
  overlays: Record<string, InputOverlayEntry>;
  autoApply?: boolean;
  transitionDelay?: number;
}

export interface AppState {
  preview: OverlayState[];
  live: OverlayState[];
  keybinds: KeybindMap;
  previewOverlayProps: Record<string, Record<string, any>>;
  liveOverlayProps: Record<string, Record<string, any>>;
  inputOverlayConfigs: Record<string, InputOverlayConfig>;
  /** Tracks whether the latest transition came from a manual TRANSITION button press or from an input config apply */
  transitionSource?: "manual" | "input";
  /** When true, entering overlays skip their reveal animation on this transition */
  disableAnimation?: boolean;
  /** The currently active vMix input key (polled by auto-apply hook) */
  vmixActiveInputKey: string | null;
  /** Snapshot of liveOverlayProps taken at the moment vmixActiveInputKey last changed (before config apply) */
  previousLiveOverlayProps: Record<string, Record<string, any>>;
}

const STORAGE_KEY = "vmix-ov-state-v2";

function buildDefaultOverlayProps(): Record<string, Record<string, any>> {
  const result: Record<string, Record<string, any>> = {};
  for (const overlay of overlays) {
    const props: Record<string, any> = {};
    if (overlay.props) {
      for (const p of overlay.props) {
        props[p.key] = p.default;
      }
    }
    result[overlay.id] = props;
  }
  return result;
}

function mergeOverlayProps(
  saved: Record<string, Record<string, any>>,
  defaults: Record<string, Record<string, any>>
): Record<string, Record<string, any>> {
  const result: Record<string, Record<string, any>> = {};
  const allKeys = new Set([...Object.keys(saved), ...Object.keys(defaults)]);
  for (const id of allKeys) {
    result[id] = { ...defaults[id], ...saved[id] };
  }
  return result;
}

const defaults = buildDefaultOverlayProps();

const defaultState: AppState = {
  preview: overlays.map((o) => ({
    id: o.id,
    enabled: false,
    offsetX: 0,
    offsetY: 0,
  })),
  live: overlays.map((o) => ({
    id: o.id,
    enabled: false,
    offsetX: 0,
    offsetY: 0,
  })),
  keybinds: {},
  previewOverlayProps: JSON.parse(JSON.stringify(defaults)),
  liveOverlayProps: JSON.parse(JSON.stringify(defaults)),
  inputOverlayConfigs: {},
  vmixActiveInputKey: null,
  previousLiveOverlayProps: JSON.parse(JSON.stringify(defaults)),
};

function createStore() {
  let state: AppState;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      const ids = overlays.map((o) => o.id);
      const d = buildDefaultOverlayProps();
      state = {
        preview: ids.map((id) => {
          const found = parsed.preview?.find((s) => s.id === id);
          return found ?? { id, enabled: false, offsetX: 0, offsetY: 0 };
        }),
        live: ids.map((id) => {
          const found = parsed.live?.find((s) => s.id === id);
          return found ?? { id, enabled: false, offsetX: 0, offsetY: 0 };
        }),
        keybinds: parsed.keybinds ?? {},
        previewOverlayProps: parsed.previewOverlayProps ? mergeOverlayProps(parsed.previewOverlayProps, d) : JSON.parse(JSON.stringify(d)),
        liveOverlayProps: parsed.liveOverlayProps ? mergeOverlayProps(parsed.liveOverlayProps, d) : JSON.parse(JSON.stringify(d)),
        inputOverlayConfigs: parsed.inputOverlayConfigs ?? {},
        vmixActiveInputKey: parsed.vmixActiveInputKey ?? null,
        previousLiveOverlayProps: parsed.previousLiveOverlayProps ? mergeOverlayProps(parsed.previousLiveOverlayProps, d) : JSON.parse(JSON.stringify(d)),
      };
    } else {
      state = JSON.parse(JSON.stringify(defaultState));
    }
  } catch {
    state = JSON.parse(JSON.stringify(defaultState));
  }

  const listeners = new Set<() => void>();

  function save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function emit() {
    save();
    listeners.forEach((fn) => fn());
    emitSocket(state);
  }

  let socketEmitter: ((s: AppState) => void) | null = null;

  if (typeof window !== "undefined") {
    import("socket.io-client").then(({ io }) => {
      const s = io("http://localhost:3002");
      socketEmitter = (st: AppState) => s.emit("state:update", st);
      // Listen for remote state updates (from other tabs/pages, e.g. OBS browser sources)
      s.on("state:update", (remoteState: AppState) => {
        if (remoteState) {
          state = remoteState;
          save();
          listeners.forEach((fn) => fn());
        }
      });
    });
  }

  function emitSocket(st: AppState) {
    socketEmitter?.(st);
  }

  function getState() {
    return state;
  }

  function subscribe(fn: () => void) {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  }

  function togglePreview(id: string) {
    const s = state.preview.find((o) => o.id === id);
    if (!s) return;
    state = {
      ...state,
      preview: state.preview.map((o) =>
        o.id === id ? { ...o, enabled: !o.enabled } : o
      ),
    };
    emit();
  }

  function setPreviewOffset(id: string, offsetX: number, offsetY: number) {
    state = {
      ...state,
      preview: state.preview.map((o) =>
        o.id === id ? { ...o, offsetX, offsetY } : o
      ),
    };
    emit();
  }

  function setKeybind(key: string, overlayId: string | null) {
    const next = { ...state.keybinds };
    if (overlayId) {
      next[key] = overlayId;
    } else {
      delete next[key];
    }
    state = { ...state, keybinds: next };
    emit();
  }

  function setOverlayProp(overlayId: string, key: string, value: any) {
    state = {
      ...state,
      previewOverlayProps: {
        ...state.previewOverlayProps,
        [overlayId]: {
          ...state.previewOverlayProps[overlayId],
          [key]: value,
        },
      },
    };
    emit();
  }

  function setInputOverlayConfig(inputKey: string, config: InputOverlayConfig | null) {
    const next = { ...state.inputOverlayConfigs };
    if (config) {
      next[inputKey] = config;
    } else {
      delete next[inputKey];
    }
    state = { ...state, inputOverlayConfigs: next };
    emit();
  }

  function applyInputOverlayConfig(inputKey: string) {
    const config = state.inputOverlayConfigs?.[inputKey];
    if (!config) return;
    // Reset all overlays to defaults (disabled with default props) so stale
    // properties from a previous input don't leak through.
    const d = buildDefaultOverlayProps();
    const defaultProps = JSON.parse(JSON.stringify(d));
    const nextPreview = state.preview.map((s) => {
      const entry = config.overlays[s.id];
      if (entry) return { ...s, enabled: entry.enabled };
      return { ...s, enabled: false };
    });
    // Build props: start fresh from defaults, then apply config entries on top
    const nextProps: Record<string, Record<string, any>> = { ...defaultProps };
    for (const [overlayId, entry] of Object.entries(config.overlays)) {
      nextProps[overlayId] = { ...nextProps[overlayId], ...entry.props };
    }
    // Only update preview, then transition to live — this preserves:
    // - Normal animation pipeline (entering overlays get reveal animation)
    // - Manual controls (user toggles from controls page are still respected)
    state = {
      ...state,
      preview: nextPreview,
      previewOverlayProps: nextProps,
    };
    transitionToLive("input", false);
  }

  function setVmixActiveInputKey(key: string | null) {
    state = {
      ...state,
      vmixActiveInputKey: key,
      previousLiveOverlayProps: JSON.parse(JSON.stringify(state.liveOverlayProps)),
    };
    emit();
  }

  function transitionToLive(source?: "manual" | "input", disableAnimation?: boolean) {
    state = {
      ...state,
      live: state.preview.map((o) => ({ ...o })),
      liveOverlayProps: JSON.parse(JSON.stringify(state.previewOverlayProps)),
      transitionSource: source ?? "manual",
      disableAnimation: disableAnimation ?? false,
    };
    emit();
  }

  return {
    getState,
    subscribe,
    togglePreview,
    setPreviewOffset,
    setKeybind,
    transitionToLive,
    setOverlayProp,
    setInputOverlayConfig,
    applyInputOverlayConfig,
    setVmixActiveInputKey,
  };
}

export const store = createStore();
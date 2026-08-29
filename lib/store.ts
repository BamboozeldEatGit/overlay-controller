import { overlays, overlayMap } from "@/user/overlays/registry";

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
  overlayProps?: Record<string, Record<string, any>>;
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
  /** The currently active OBS scene UUID (tracked by OBS auto-apply) */
  obsActiveSceneUuid: string | null;
  /** Snapshot of liveOverlayProps taken at the moment active key last changed (before config apply) */
  previousLiveOverlayProps: Record<string, Record<string, any>>;
  /** Which broadcast software mode is active */
  broadcastMode: "vmix" | "obs";
  /** OBS WebSocket URL */
  obsUrl: string;
  /** OBS WebSocket password */
  obsPassword: string;
  /** Whether OBS WebSocket is connected */
  obsConnected: boolean;
  /** Timestamp when SceneTransitionVideoEnded last fired (for stinger-aware prop switching) */
  sceneTransitionVideoEndedAt: number | null;
  /** Overlay ids currently staged in the sidebar (created copies) */
  addedOverlays?: string[];
  /** Seconds without a hub heartbeat before we treat the realtime connection as dead */
  hubDisconnectSeconds?: number;
  /** Scene/input (vmix key or obs sceneUuid) selected as the next transition target */
  nextSourceKey?: string | null;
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
  obsActiveSceneUuid: null,
  previousLiveOverlayProps: JSON.parse(JSON.stringify(defaults)),
  broadcastMode: "vmix",
  obsUrl: "ws://localhost:4455",
  obsPassword: "",
  obsConnected: false,
  sceneTransitionVideoEndedAt: null,
  addedOverlays: [],
  hubDisconnectSeconds: 6,
  nextSourceKey: null,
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
        obsActiveSceneUuid: parsed.obsActiveSceneUuid ?? null,
        previousLiveOverlayProps: parsed.previousLiveOverlayProps ? mergeOverlayProps(parsed.previousLiveOverlayProps, d) : JSON.parse(JSON.stringify(d)),
        broadcastMode: parsed.broadcastMode ?? "vmix",
        obsUrl: parsed.obsUrl ?? "ws://localhost:4455",
        obsPassword: parsed.obsPassword ?? "",
        obsConnected: parsed.obsConnected ?? false,
        sceneTransitionVideoEndedAt: parsed.sceneTransitionVideoEndedAt ?? null,
        addedOverlays: parsed.addedOverlays ?? [],
        hubDisconnectSeconds: parsed.hubDisconnectSeconds ?? 6,
        nextSourceKey: parsed.nextSourceKey ?? null,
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

  function clearKeybind(action: string) {
    const next = { ...state.keybinds };
    for (const key of Object.keys(next)) {
      if (next[key] === action) delete next[key];
    }
    state = { ...state, keybinds: next };
    emit();
  }

  function stageOverlay(id: string) {
    const addedOverlays = state.addedOverlays ?? [];
    state = {
      ...state,
      addedOverlays: addedOverlays.includes(id) ? addedOverlays : [...addedOverlays, id],
      preview: state.preview.map((o) => (o.id === id ? { ...o, enabled: true } : o)),
    };
    emit();
  }

  function unstageOverlay(id: string) {
    state = {
      ...state,
      addedOverlays: (state.addedOverlays ?? []).filter((x) => x !== id),
      preview: state.preview.map((o) => (o.id === id ? { ...o, enabled: false } : o)),
    };
    emit();
  }

  function runPropAction(overlayId: string, propKey: string) {
    const config = overlayMap[overlayId];
    const propDef = config?.props?.find((p) => p.key === propKey);
    if (!propDef?.action) return;
    const action = propDef.action;
    const currentProps = { ...(state.previewOverlayProps[overlayId] ?? {}) };
    const nextProps: Record<string, any> = { ...currentProps };

    switch (action.type) {
      case "increment":
        for (const target of action.targets ?? []) {
          nextProps[target] = (currentProps[target] ?? 0) + (action.by ?? 1);
        }
        break;
      case "set":
        for (const target of action.targets ?? []) {
          nextProps[target] = action.value;
        }
        break;
      case "cycle": {
        const steps = action.steps;
        if (steps?.length) {
          const idx = steps.findIndex((s) =>
            Object.entries(s).every(([k, v]) => currentProps[k] === v)
          );
          const next = steps[(idx + 1) % steps.length];
          for (const [k, v] of Object.entries(next)) nextProps[k] = v;
        }
        break;
      }
    }

    state = {
      ...state,
      previewOverlayProps: {
        ...state.previewOverlayProps,
        [overlayId]: nextProps,
      },
    };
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
    // Update only the overlays this config manages; leave others untouched
    // so manual toggles from the controls page survive config apply.
    const nextPreview = state.preview.map((s) => {
      const entry = config.overlays[s.id];
      if (entry) return { ...s, enabled: entry.enabled };
      return s;
    });
    // Apply config props on top of existing preview props
    const nextProps: Record<string, Record<string, any>> = { ...state.previewOverlayProps };
    for (const [overlayId, entry] of Object.entries(config.overlays)) {
      nextProps[overlayId] = { ...nextProps[overlayId], ...entry.props };
    }
    // Also merge props from "-" mode overlays (don't touch enabled state)
    if (config.overlayProps) {
      for (const [overlayId, props] of Object.entries(config.overlayProps)) {
        nextProps[overlayId] = { ...nextProps[overlayId], ...props };
      }
    }
    state = {
      ...state,
      preview: nextPreview,
      previewOverlayProps: nextProps,
    };
    transitionToLive("input", false);
  }

  function previewInputOverlayConfig(inputKey: string | null) {
    if (!inputKey) return;
    const config = state.inputOverlayConfigs?.[inputKey];
    if (!config) return;
    // Same as applyInputOverlayConfig but only stages into the preview bus;
    // the live bus is left untouched until a real transition happens.
    const nextPreview = state.preview.map((s) => {
      const entry = config.overlays[s.id];
      if (entry) return { ...s, enabled: entry.enabled };
      return s;
    });
    const nextProps: Record<string, Record<string, any>> = { ...state.previewOverlayProps };
    for (const [overlayId, entry] of Object.entries(config.overlays)) {
      nextProps[overlayId] = { ...nextProps[overlayId], ...entry.props };
    }
    if (config.overlayProps) {
      for (const [overlayId, props] of Object.entries(config.overlayProps)) {
        nextProps[overlayId] = { ...nextProps[overlayId], ...props };
      }
    }
    state = {
      ...state,
      preview: nextPreview,
      previewOverlayProps: nextProps,
    };
    emit();
  }

  function setBroadcastActiveKey(key: string | null) {
    state = {
      ...state,
      vmixActiveInputKey: state.broadcastMode === "vmix" ? key : state.vmixActiveInputKey,
      obsActiveSceneUuid: state.broadcastMode === "obs" ? key : state.obsActiveSceneUuid,
      previousLiveOverlayProps: JSON.parse(JSON.stringify(state.liveOverlayProps)),
    };
    emit();
  }

  function setBroadcastMode(mode: "vmix" | "obs") {
    state = { ...state, broadcastMode: mode };
    emit();
  }

  function setObsUrl(url: string) {
    state = { ...state, obsUrl: url };
    emit();
  }

  function setObsPassword(password: string) {
    state = { ...state, obsPassword: password };
    emit();
  }

  function setObsConnected(connected: boolean) {
    state = { ...state, obsConnected: connected };
    emit();
  }

  function setSceneTransitionVideoEnded() {
    state = { ...state, sceneTransitionVideoEndedAt: Date.now() };
    emit();
  }

  function setHubDisconnectSeconds(seconds: number) {
    const n = Math.max(3, Math.min(30, Math.round(seconds)));
    state = { ...state, hubDisconnectSeconds: n };
    emit();
  }

  function setNextSourceKey(key: string | null) {
    state = { ...state, nextSourceKey: key };
    emit();
  }

  function resetSceneTransitionVideoEnded() {
    state = { ...state, sceneTransitionVideoEndedAt: null };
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
    clearKeybind,
    stageOverlay,
    unstageOverlay,
    runPropAction,
    transitionToLive,
    setOverlayProp,
    setInputOverlayConfig,
    applyInputOverlayConfig,
    previewInputOverlayConfig,
    setBroadcastActiveKey,
    setBroadcastMode,
    setObsUrl,
    setObsPassword,
    setObsConnected,
    setSceneTransitionVideoEnded,
    resetSceneTransitionVideoEnded,
    setHubDisconnectSeconds,
    setNextSourceKey,
  };
}

export const store = createStore();
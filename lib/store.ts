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

/** A single independent staging bus (preview tab). Each tab holds its own
 *  overlay selection, per-overlay props, and next-source target so an
 *  operator can prepare up to five completely separate broadcasts
 *  simultaneously without any of them touching the live output until
 *  explicitly transitioned. */
export interface PreviewTabState {
  id: string;            // "green" | "yellow" | "blue" | "purple" | "red"
  name: string;          // e.g. "Preview Green"
  color: string;         // tailwind text/border color class
  overlays: OverlayState[];   // overlays staged in this tab
  overlayProps: Record<string, Record<string, any>>; // props for this tab's overlays
  nextSourceKey: string | null; // scene/input this tab will transition to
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
  /** Five independent staging buses (preview tabs). Each is a fully isolated
   *  staging environment with its own overlays, props, and next-source key. */
  previewTabs: Record<string, PreviewTabState>;
  /** The id of the currently selected preview tab. The global `preview` and
   *  `previewOverlayProps` fields mirror this tab's content for backward
   *  compatibility with the previewout browser source. */
  activePreviewTab: string;
  /** Agent mode — when enabled, an AI agent can send requests to the server
   *  to do everything a human can from the UI, plus every OBS obs-websocket
   *  capability. */
  agentMode: boolean;
  /** API key required to authenticate agent requests (blank = no auth required). */
  agentApiKey: string;
  /** Optional callback URL the server posts agent command results to. */
  agentCallbackUrl: string | null;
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

function mergePreviewTabs(
  saved: Record<string, PreviewTabState>,
  defaults: Record<string, Record<string, any>>
): Record<string, PreviewTabState> {
  const result: Record<string, PreviewTabState> = { ...saved };
  for (const [tabId, tabDef] of Object.entries(buildPreviewTabs(defaults))) {
    const savedTab = saved[tabId];
    if (!savedTab) {
      result[tabId] = tabDef;
      continue;
    }
    result[tabId] = {
      ...tabDef,
      ...savedTab,
      overlays: tabDef.overlays.map((o) => {
        const found = savedTab.overlays?.find((s) => s.id === o.id);
        return found ?? o;
      }),
      overlayProps: savedTab.overlayProps
        ? mergeOverlayProps(savedTab.overlayProps, defaults)
        : JSON.parse(JSON.stringify(defaults)),
      nextSourceKey: savedTab.nextSourceKey ?? null,
    };
  }
  return result;
}

const defaults = buildDefaultOverlayProps();

const PREVIEW_TABS: PreviewTabState[] = [
  {
    id: "green",
    name: "Preview Green",
    color: "text-emerald-400 border-emerald-500/40",
    overlays: overlays.map((o) => ({ id: o.id, enabled: false, offsetX: 0, offsetY: 0 })),
    overlayProps: {},
    nextSourceKey: null,
  },
  {
    id: "yellow",
    name: "Preview Yellow",
    color: "text-amber-400 border-amber-500/40",
    overlays: overlays.map((o) => ({ id: o.id, enabled: false, offsetX: 0, offsetY: 0 })),
    overlayProps: {},
    nextSourceKey: null,
  },
  {
    id: "blue",
    name: "Preview Blue",
    color: "text-blue-400 border-blue-500/40",
    overlays: overlays.map((o) => ({ id: o.id, enabled: false, offsetX: 0, offsetY: 0 })),
    overlayProps: {},
    nextSourceKey: null,
  },
  {
    id: "purple",
    name: "Preview Purple",
    color: "text-violet-400 border-violet-500/40",
    overlays: overlays.map((o) => ({ id: o.id, enabled: false, offsetX: 0, offsetY: 0 })),
    overlayProps: {},
    nextSourceKey: null,
  },
  {
    id: "red",
    name: "Preview Red",
    color: "text-rose-400 border-rose-500/40",
    overlays: overlays.map((o) => ({ id: o.id, enabled: false, offsetX: 0, offsetY: 0 })),
    overlayProps: {},
    nextSourceKey: null,
  },
];

function buildPreviewTabs(defaults: Record<string, Record<string, any>>): Record<string, PreviewTabState> {
  const tabs: Record<string, PreviewTabState> = {};
  for (const tab of PREVIEW_TABS) {
    tabs[tab.id] = {
      ...tab,
      overlayProps: JSON.parse(JSON.stringify(defaults)),
    };
  }
  return tabs;
}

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
  previewTabs: buildPreviewTabs(defaults),
  activePreviewTab: "green",
  agentMode: false,
  agentApiKey: "",
  agentCallbackUrl: null,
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
        previewTabs: parsed.previewTabs ? mergePreviewTabs(parsed.previewTabs, d) : buildPreviewTabs(d),
        activePreviewTab: parsed.activePreviewTab ?? "green",
        agentMode: parsed.agentMode ?? false,
        agentApiKey: parsed.agentApiKey ?? "",
        agentCallbackUrl: parsed.agentCallbackUrl ?? null,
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

  // -------------------- Preview Tab (ME bus) methods --------------------

  /** Switch the active preview tab. The global `preview`/`previewOverlayProps`
   *  are mirrored from the selected tab so the previewout browser source and
   *  legacy TRANSITION button keep working against the active tab. */
  function setActivePreviewTab(tabId: string) {
    if (!(tabId in state.previewTabs)) return;
    const tab = state.previewTabs[tabId];
    state = {
      ...state,
      activePreviewTab: tabId,
      preview: tab.overlays.map((o) => ({ ...o })),
      previewOverlayProps: JSON.parse(JSON.stringify(tab.overlayProps)),
    };
    emit();
  }

  /** Get a preview tab by id. */
  function getPreviewTab(tabId: string): PreviewTabState | undefined {
    return state.previewTabs[tabId];
  }

  /** Set a single prop inside a specific preview tab (staged, not live). */
  function setTabOverlayProp(tabId: string, overlayId: string, key: string, value: any) {
    const tab = state.previewTabs[tabId];
    if (!tab) return;
    const nextProps = {
      ...tab.overlayProps,
      [overlayId]: { ...tab.overlayProps[overlayId], [key]: value },
    };
    state = {
      ...state,
      previewTabs: { ...state.previewTabs, [tabId]: { ...tab, overlayProps: nextProps } },
    };
    if (state.activePreviewTab === tabId) {
      state = {
        ...state,
        previewOverlayProps: JSON.parse(JSON.stringify(nextProps)),
      };
    }
    emit();
  }

  /** Toggle an overlay's enabled state inside a specific preview tab. */
  function setTabOverlayEnabled(tabId: string, overlayId: string, enabled: boolean) {
    const tab = state.previewTabs[tabId];
    if (!tab) return;
    const nextOverlays = tab.overlays.map((o) =>
      o.id === overlayId ? { ...o, enabled } : o
    );
    state = {
      ...state,
      previewTabs: { ...state.previewTabs, [tabId]: { ...tab, overlays: nextOverlays } },
    };
    if (state.activePreviewTab === tabId) {
      state = {
        ...state,
        preview: state.preview.map((o) =>
          o.id === overlayId ? { ...o, enabled } : o
        ),
      };
    }
    emit();
  }

  /** Set an overlay's offset inside a specific preview tab. */
  function setTabOverlayOffset(tabId: string, overlayId: string, offsetX: number, offsetY: number) {
    const tab = state.previewTabs[tabId];
    if (!tab) return;
    const nextOverlays = tab.overlays.map((o) =>
      o.id === overlayId ? { ...o, offsetX, offsetY } : o
    );
    state = {
      ...state,
      previewTabs: { ...state.previewTabs, [tabId]: { ...tab, overlays: nextOverlays } },
    };
    if (state.activePreviewTab === tabId) {
      state = {
        ...state,
        preview: state.preview.map((o) =>
          o.id === overlayId ? { ...o, offsetX, offsetY } : o
        ),
      };
    }
    emit();
  }

  /** Set the next-source (scene/input) target for a specific preview tab. */
  function setTabNextSourceKey(tabId: string, key: string | null) {
    const tab = state.previewTabs[tabId];
    if (!tab) return;
    state = {
      ...state,
      previewTabs: { ...state.previewTabs, [tabId]: { ...tab, nextSourceKey: key } },
    };
    emit();
  }

  /** Stage an input overlay config into a specific preview tab (preview only, not live). */
  function previewTabInputOverlayConfig(tabId: string, inputKey: string | null) {
    if (!inputKey) return;
    const tab = state.previewTabs[tabId];
    const config = state.inputOverlayConfigs?.[inputKey];
    if (!tab || !config) return;
    const nextOverlays = tab.overlays.map((s) => {
      const entry = config.overlays[s.id];
      if (entry) return { ...s, enabled: entry.enabled };
      return s;
    });
    const nextProps: Record<string, Record<string, any>> = { ...tab.overlayProps };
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
      previewTabs: {
        ...state.previewTabs,
        [tabId]: { ...tab, overlays: nextOverlays, overlayProps: nextProps },
      },
    };
    if (state.activePreviewTab === tabId) {
      state = {
        ...state,
        preview: nextOverlays,
        previewOverlayProps: JSON.parse(JSON.stringify(nextProps)),
      };
    }
    emit();
  }

  /** Apply an input overlay config to a specific preview tab AND transition
   *  that tab to live (the tab's staged state becomes the new live output). */
  function applyTabInputOverlayConfig(tabId: string, inputKey: string) {
    previewTabInputOverlayConfig(tabId, inputKey);
    transitionTabToLive(tabId, "input", false);
  }

  /** Transition a specific preview tab to live. The tab's overlays and props
   *  are copied onto the live bus, overwriting whatever was live before. This
   *  is the "fire this tab now" action — zero-loss for the other tabs. */
  function transitionTabToLive(tabId: string, source?: "manual" | "input", disableAnimation?: boolean) {
    const tab = state.previewTabs[tabId];
    if (!tab) return;
    state = {
      ...state,
      live: tab.overlays.map((o) => ({ ...o })),
      liveOverlayProps: JSON.parse(JSON.stringify(tab.overlayProps)),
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
    // Preview tab API
    setActivePreviewTab,
    getPreviewTab,
    setTabOverlayProp,
    setTabOverlayEnabled,
    setTabOverlayOffset,
    setTabNextSourceKey,
    previewTabInputOverlayConfig,
    applyTabInputOverlayConfig,
    transitionTabToLive,
    // -------------------- Agent Mode API --------------------
    setAgentMode,
    setAgentApiKey,
    setAgentCallbackUrl,
    getAgentConfig,
  };

  // Agent mode methods
  function setAgentMode(enabled: boolean) {
    state = { ...state, agentMode: enabled };
    emit();
  }

  function setAgentApiKey(key: string) {
    state = { ...state, agentApiKey: key };
    emit();
  }

  function setAgentCallbackUrl(url: string | null) {
    state = { ...state, agentCallbackUrl: url };
    emit();
  }

  function getAgentConfig() {
    return {
      agentMode: state.agentMode,
      agentApiKey: state.agentApiKey,
      agentCallbackUrl: state.agentCallbackUrl,
    };
  }
}

export const store = createStore();
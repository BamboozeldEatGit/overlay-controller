"use client";

import { useEffect, useState, useCallback, useRef, useMemo, useSyncExternalStore } from "react";
import { store, type AppState } from "@/lib/store";
import { overlays, overlayImports, overlayMap, type PropDefinition } from "@/user/overlays/registry";
import { ObsWebSocketClient, type ObsScene } from "@/lib/obs";

const STORAGE_KEY = "vmix-ov-state-v2";

const subscribe = (cb: () => void) => store.subscribe(cb);
const getSnapshot = () => store.getState();
const serverSnapshot: AppState = {
  preview: overlays.map((o) => ({ id: o.id, enabled: true, offsetX: 0, offsetY: 0 })),
  live: overlays.map((o) => ({ id: o.id, enabled: true, offsetX: 0, offsetY: 0 })),
  keybinds: {},
  previewOverlayProps: {},
  liveOverlayProps: {},
  inputOverlayConfigs: {},
  vmixActiveInputKey: null,
  obsActiveSceneUuid: null,
  previousLiveOverlayProps: {},
  broadcastMode: "vmix",
  obsUrl: "ws://localhost:4455",
  obsPassword: "",
  obsConnected: false,
  sceneTransitionVideoEndedAt: null,
};
const getServerSnapshot = () => serverSnapshot;

function executeAction(overlayId: string, propKey: string) {
  const config = overlayMap[overlayId];
  const propDef = config?.props?.find((p) => p.key === propKey);
  if (!propDef?.action) return;
  const action = propDef.action;
  const previewProps = store.getState().previewOverlayProps[overlayId] ?? {};

  switch (action.type) {
    case "increment":
      for (const target of action.targets ?? []) {
        const current = previewProps[target] ?? 0;
        store.setOverlayProp(overlayId, target, current + (action.by ?? 1));
      }
      break;
    case "set":
      for (const target of action.targets ?? []) {
        store.setOverlayProp(overlayId, target, action.value);
      }
      break;
    case "cycle": {
      const steps = action.steps;
      if (!steps?.length) break;
      const idx = steps.findIndex((s) =>
        Object.entries(s).every(([k, v]) => previewProps[k] === v)
      );
      const next = steps[(idx + 1) % steps.length];
      for (const [k, v] of Object.entries(next)) {
        store.setOverlayProp(overlayId, k, v);
      }
      break;
    }
  }
}

function eventToShortcut(e: { key: string; ctrlKey: boolean; shiftKey: boolean; altKey: boolean; metaKey: boolean }): string {
  const parts: string[] = [];
  if (e.ctrlKey) parts.push("ctrl");
  if (e.shiftKey) parts.push("shift");
  if (e.altKey) parts.push("alt");
  if (e.metaKey) parts.push("meta");
  const key = e.key;
  if (key === "Control" || key === "Shift" || key === "Alt" || key === "Meta") return "";
  const normalizedKey = key.length === 1 ? key.toLowerCase() : key;
  parts.push(normalizedKey);
  return parts.join("+");
}

function formatShortcut(s: string): string {
  return s.split("+").map((p) => {
    if (p === "ctrl") return "Ctrl";
    if (p === "shift") return "Shift";
    if (p === "alt") return "Alt";
    if (p === "meta") return "Meta";
    if (p === " ") return "Space";
    if (p === "enter") return "Enter";
    if (p === "escape") return "Esc";
    if (p === "arrowup") return "↑";
    if (p === "arrowdown") return "↓";
    if (p === "arrowleft") return "←";
    if (p === "arrowright") return "→";
    if (p === "tab") return "Tab";
    if (p === "backspace") return "Bksp";
    return p.toUpperCase();
  }).join("+");
}

export default function Controls() {
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [status, setStatus] = useState<"connecting" | "connected" | "disconnected">("connecting");

  // OBS transition state
  const [obsScenes, setObsScenes] = useState<ObsScene[]>([]);
  const [obsTransitions, setObsTransitions] = useState<{ transitionName: string; transitionKind: string }[]>([]);
  const [destSceneUuid, setDestSceneUuid] = useState<string | null>(null);
  const [selectedTransition, setSelectedTransition] = useState("Cut");
  const [ignoreConfig, setIgnoreConfig] = useState(false);
  const [sceneTransitionEnabled, setSceneTransitionEnabled] = useState(false);
  const obsClientRef = useRef<ObsWebSocketClient | null>(null);

  // Fetch OBS scenes and transitions periodically
  useEffect(() => {
    if (state.broadcastMode !== "obs") return;
    let mounted = true;
    let initialFillDone = false;
    async function fetchObsData() {
      try {
        const s = store.getState();
        const client = new ObsWebSocketClient(s.obsUrl, s.obsPassword);
        obsClientRef.current = client;
        await client.connect();
        const [scenes, transitions] = await Promise.all([
          client.getSceneList(),
          client.getTransitionList(),
        ]);
        if (!mounted) { client.disconnect(); return; }
        setObsScenes(scenes);
        if (transitions.length > 0 && !transitions.find(t => t.transitionName === selectedTransition)) {
          setSelectedTransition(transitions[0].transitionName);
        }
        setObsTransitions(transitions);
        if (!initialFillDone) {
          initialFillDone = true;
          try {
            const preview = await client.getCurrentPreviewScene();
            if (preview && mounted) setDestSceneUuid(preview.sceneUuid);
          } catch {
            try {
              const program = await client.getCurrentProgramScene();
              if (program && mounted) setDestSceneUuid(program.sceneUuid);
            } catch {}
          }
        }
        client.disconnect();
      } catch {}
    }
    fetchObsData();
    const id = setInterval(fetchObsData, 10000);
    return () => { mounted = false; clearInterval(id); };
  }, [state.broadcastMode]);

  async function handleObsTransition() {
    const uuid = destSceneUuid;
    const transition = selectedTransition;
    const skipConfig = ignoreConfig;
    const doSceneSwitch = sceneTransitionEnabled;
    if (!uuid || !transition) return;
    const s = store.getState();
    const client = new ObsWebSocketClient(s.obsUrl, s.obsPassword);
    try {
      await client.connect();
      if (doSceneSwitch && !skipConfig) {
        store.applyInputOverlayConfig(uuid);
      } else if (!doSceneSwitch) {
        store.transitionToLive();
      }
      if (doSceneSwitch) {
        const sceneName = obsScenes.find(sc => sc.sceneUuid === uuid)?.sceneName;
        let prevTransition: { transitionName: string; transitionDuration: number } | null = null;
        try { prevTransition = await client.getCurrentSceneTransition(); } catch {}
        await client.setCurrentSceneTransition(transition);
        await client.setCurrentProgramScene(uuid, sceneName);
        if (prevTransition) {
          setTimeout(async () => {
            try {
              await client.setCurrentSceneTransition(prevTransition!.transitionName);
              await client.setCurrentSceneTransitionDuration(prevTransition!.transitionDuration);
            } catch {}
          }, 1000);
        }
      }
      client.disconnect();
    } catch (err) {
      console.error("OBS transition failed", err);
    }
  }



  useEffect(() => {
    async function connect() {
      const mode = store.getState().broadcastMode;
      if (mode === "obs") {
        setStatus(store.getState().obsConnected ? "connected" : "disconnected");
        return;
      }
      try {
        const res = await fetch("/api/vmix");
        if (!res.ok) throw new Error("Not OK");
        const text = await res.text();
        setStatus(text.includes("<vmix") ? "connected" : "disconnected");
      } catch {
        setStatus("disconnected");
      }
    }
    connect();
    const interval = setInterval(connect, 10000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    function onStorage(e: StorageEvent) {
      if (e.key !== STORAGE_KEY) return;
      const raw = e.newValue;
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw) as AppState;
        store.subscribe(() => {})(); // force store to stay fresh
        // Force re-render by notifying store listeners
      } catch {}
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.repeat) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const shortcut = eventToShortcut(e);
      const action = state.keybinds[shortcut];
      if (!action) return;
      if (action === "__transition__") {
        store.transitionToLive();
      } else if (action.startsWith("__action__:")) {
        const parts = action.split(":");
        if (parts.length === 3) {
          executeAction(parts[1], parts[2]);
        }
      } else if (action.startsWith("__prop_toggle__:")) {
        const parts = action.split(":");
        if (parts.length === 3) {
          const current = store.getState().previewOverlayProps[parts[1]]?.[parts[2]] ?? false;
          store.setOverlayProp(parts[1], parts[2], !current);
        }
      } else {
        store.togglePreview(action);
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [state.keybinds]);

  return (
    <div className="flex flex-col h-full bg-zinc-950 text-zinc-100">
      <header className="flex items-center justify-between px-4 h-12 border-b border-zinc-800 bg-zinc-900 shrink-0">
        <div className="flex items-center gap-4">
          <div
            className={`w-2.5 h-2.5 rounded-full ${
              status === "connected"
                ? "bg-green-500"
                : status === "connecting"
                ? "bg-yellow-500"
                : "bg-red-500"
            }`}
          />
          <a href="/" className="text-sm text-zinc-500 hover:text-zinc-300 transition-colors">Dashboard</a>
          <span className="text-sm text-zinc-100">Controls</span>
          <a href="/inputs" className="text-sm text-zinc-500 hover:text-zinc-300 transition-colors">{state.broadcastMode === "obs" ? "Scenes" : "Inputs"}</a>
          <a href="/streamout" className="text-sm text-zinc-500 hover:text-zinc-300 transition-colors">Stream Output &rarr;</a>
          <a href="/settings" className="text-sm text-zinc-500 hover:text-zinc-300 transition-colors">Settings</a>
        </div>
      </header>

      <div className="flex-1 flex flex-col p-4 gap-4 min-h-0">
        <div className="flex gap-4 flex-shrink-0 min-h-0">
          <PreviewPane label="PREVIEW"
            overlays={state.preview}
            overlayProps={state.previewOverlayProps}
          />
          {state.broadcastMode === "obs" ? (
            <div className="flex flex-col items-center gap-2 min-w-[180px]">
              <button
                onClick={destSceneUuid ? handleObsTransition : undefined}
                className={`px-6 py-3 rounded-lg font-semibold text-sm transition-colors whitespace-nowrap w-full ${
                  destSceneUuid
                    ? "bg-emerald-600 hover:bg-emerald-500"
                    : "bg-zinc-700 text-zinc-400 cursor-not-allowed"
                }`}
                disabled={!destSceneUuid}
              >
                ▶ TRANSITION
              </button>
              <TransitionKeybind state={state} />
              <select
                value={selectedTransition}
                onChange={(e) => setSelectedTransition(e.target.value)}
                className="w-full h-8 bg-zinc-800 rounded text-xs text-zinc-300 px-2 border border-zinc-700 focus:outline-none focus:border-zinc-500"
              >
                {obsTransitions.map((t) => (
                  <option key={t.transitionName} value={t.transitionName}>{t.transitionName}</option>
                ))}
              </select>
              <select
                value={destSceneUuid ?? ""}
                onChange={(e) => setDestSceneUuid(e.target.value || null)}
                className="w-full h-8 bg-zinc-800 rounded text-xs text-zinc-300 px-2 border border-zinc-700 focus:outline-none focus:border-zinc-500"
              >
                <option value="" disabled>Select scene...</option>
                {obsScenes.map((s) => (
                  <option key={s.sceneUuid} value={s.sceneUuid}>{s.sceneName}</option>
                ))}
              </select>
              <label className="flex items-center gap-2 text-xs text-zinc-400 cursor-pointer w-full">
                <button
                  onClick={() => setIgnoreConfig(!ignoreConfig)}
                  className={`w-6 h-3.5 rounded-full transition-colors relative shrink-0 ${
                    ignoreConfig ? "bg-amber-600" : "bg-zinc-700"
                  }`}
                >
                  <div
                    className={`w-2.5 h-2.5 rounded-full bg-white absolute top-0.5 transition-transform ${
                      ignoreConfig ? "translate-x-3" : "translate-x-0.5"
                    }`}
                  />
                </button>
                Ignore Config
              </label>
              <label className="flex items-center gap-2 text-xs text-zinc-400 cursor-pointer w-full">
                <button
                  onClick={() => setSceneTransitionEnabled(!sceneTransitionEnabled)}
                  className={`w-6 h-3.5 rounded-full transition-colors relative shrink-0 ${
                    sceneTransitionEnabled ? "bg-emerald-600" : "bg-zinc-700"
                  }`}
                >
                  <div
                    className={`w-2.5 h-2.5 rounded-full bg-white absolute top-0.5 transition-transform ${
                      sceneTransitionEnabled ? "translate-x-3" : "translate-x-0.5"
                    }`}
                  />
                </button>
                Scene Transition
              </label>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <button
                onClick={() => store.transitionToLive()}
                className="px-6 py-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 font-semibold text-sm transition-colors whitespace-nowrap"
              >
                ▶ TRANSITION
              </button>
              <TransitionKeybind state={state} />
            </div>
          )}
          <PreviewPane label="LIVE" overlays={state.live} overlayProps={state.liveOverlayProps} />
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto">
          <OverlayList state={state} />
        </div>
      </div>
    </div>
  );
}

function PreviewPane({ label, overlays: overlayStates, overlayProps }: { label: string; overlays: AppState["preview"]; overlayProps: Record<string, Record<string, any>> }) {
  const loaded = useRef(false);
  const [, force] = useState(0);

  useEffect(() => {
    Promise.all(overlays.map((o) => o.import())).then(() => {
      loaded.current = true;
      force((n) => n + 1);
    });
  }, []);

  const enabled = overlayStates.filter((s) => s.enabled);
  const sorted = enabled
    .map((s) => ({ state: s, config: overlays.find((o) => o.id === s.id)! }))
    .filter((x) => x.config)
    .sort((a, b) => b.config.priority - a.config.priority);

  return (
    <div className="flex-1 flex flex-col min-w-0">
      <div className="text-[10px] tracking-widest text-zinc-500 mb-1.5 px-0.5">{label}</div>
      <div className="relative w-full flex-1 bg-zinc-900 rounded-lg overflow-hidden" style={{ aspectRatio: "16/9" }}>
        {loaded.current &&
          sorted.map(({ state: s, config }) => (
            <OverlayLayer key={s.id} config={config} offsetX={s.offsetX} offsetY={s.offsetY} overlayProps={overlayProps[config.id] ?? {}} />
          ))}
      </div>
    </div>
  );
}

function OverlayLayer({
  config,
  offsetX,
  offsetY,
  overlayProps,
}: {
  config: (typeof overlays)[number];
  offsetX: number;
  offsetY: number;
  overlayProps: Record<string, any>;
}) {
  const [Component, setComponent] = useState<React.ComponentType<any> | null>(null);

  useEffect(() => {
    config.import().then((mod) => setComponent(() => mod.default));
  }, [config]);

  return (
    <div
      className="absolute inset-0"
      style={{ zIndex: config.priority, transform: `translate(${offsetX}px, ${offsetY}px)` }}
    >
      {Component && <Component phase="entered" {...overlayProps} />}
    </div>
  );
}

function OverlayList({ state }: { state: AppState }) {
  return (
    <div className="shrink-0">
      <div className="text-xs text-zinc-500 mb-2">Overlay Controls</div>
      <div className="grid grid-cols-1 gap-2">
        {overlays.map((overlay) => {
          const previewState = state.preview.find((s) => s.id === overlay.id)!;
          const liveState = state.live.find((s) => s.id === overlay.id)!;
          const bindKey = Object.entries(state.keybinds).find(([, v]) => v === overlay.id)?.[0] ?? null;
          return (
            <OverlayRow
              key={overlay.id}
              overlay={overlay}
              previewState={previewState}
              liveState={liveState}
              bindKey={bindKey}
              overlayProps={state.previewOverlayProps[overlay.id] ?? {}}
            />
          );
        })}
      </div>
    </div>
  );
}

function OverlayRow({
  overlay,
  previewState,
  liveState,
  bindKey,
  overlayProps,
}: {
  overlay: (typeof overlays)[number];
  previewState: AppState["preview"][number];
  liveState: AppState["live"][number];
  bindKey: string | null;
  overlayProps: Record<string, any>;
}) {
  const [capturing, setCapturing] = useState(false);
  const [showProps, setShowProps] = useState(false);
  const switchRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!capturing) return;
    function onKey(e: KeyboardEvent) {
      const shortcut = eventToShortcut(e);
      if (!shortcut) return;
      e.preventDefault();
      store.setKeybind(shortcut, overlay.id);
      setCapturing(false);
      switchRef.current?.focus();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [capturing, overlay.id]);

  const hasProps = overlay.props && overlay.props.length > 0;

  return (
    <div className="flex flex-col rounded-lg bg-zinc-900 border border-zinc-800">
      <div className="flex items-center gap-3 px-3 py-2">
        <div className="relative shrink-0">
          <button
            ref={switchRef}
            onClick={() => {
              if (capturing) return;
              store.togglePreview(overlay.id);
            }}
            onDoubleClick={() => setCapturing(true)}
            className={`w-8 h-5 rounded-full transition-colors relative ${
              previewState.enabled ? "bg-emerald-600" : "bg-zinc-700"
            }`}
          >
            <div
              className={`w-3.5 h-3.5 rounded-full bg-white absolute top-0.5 flex items-center justify-center transition-transform ${
                previewState.enabled ? "translate-x-4" : "translate-x-0.5"
              }`}
            >
              {capturing ? (
                <span className="text-[6px] font-bold text-zinc-800">?</span>
              ) : bindKey && bindKey.length <= 2 ? (
                <span className="text-[6px] font-bold text-zinc-800">{formatShortcut(bindKey)}</span>
              ) : null}
            </div>
          </button>
          {capturing && <span className="absolute -bottom-3.5 left-0 text-[8px] text-zinc-400 whitespace-nowrap">press a key</span>}
          {bindKey && !capturing && (
            <button
              onClick={() => store.setKeybind(bindKey, null)}
              className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-zinc-700 hover:bg-zinc-500 text-[8px] text-zinc-300 flex items-center justify-center leading-none"
            >
              &times;
            </button>
          )}
        </div>

        {bindKey && !capturing && (
          <kbd className="text-[9px] px-1 py-[1px] bg-zinc-800 rounded text-zinc-400 font-mono shrink-0 max-w-[80px] truncate">
            {formatShortcut(bindKey)}
          </kbd>
        )}

        <div className="flex-1 min-w-0">
          <div className="text-sm font-medium truncate">{overlay.name}</div>
          <div className="text-[10px] text-zinc-500">
            {overlay.position} &middot; P{overlay.priority}
            {liveState.enabled && !previewState.enabled && (
              <span className="text-amber-500 ml-2">(live)</span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-[10px] text-zinc-600">X</span>
          <input
            type="number"
            value={previewState.offsetX}
            onChange={(e) => store.setPreviewOffset(overlay.id, Number(e.target.value), previewState.offsetY)}
            className="w-14 h-7 bg-zinc-800 rounded text-xs text-center text-zinc-300 border border-zinc-700 focus:outline-none focus:border-zinc-500"
          />
          <span className="text-[10px] text-zinc-600">Y</span>
          <input
            type="number"
            value={previewState.offsetY}
            onChange={(e) => store.setPreviewOffset(overlay.id, previewState.offsetX, Number(e.target.value))}
            className="w-14 h-7 bg-zinc-800 rounded text-xs text-center text-zinc-300 border border-zinc-700 focus:outline-none focus:border-zinc-500"
          />
        </div>

        {hasProps && (
          <button
            onClick={() => setShowProps(!showProps)}
            className="text-[10px] text-zinc-500 hover:text-zinc-300 transition-colors shrink-0"
          >
            {showProps ? "Props ▲" : "Props ▼"}
          </button>
        )}
      </div>

      {hasProps && showProps && (
        <div className="px-3 pb-2 pt-0 border-t border-zinc-800 mt-1">
          <PropEditor overlay={overlay} overlayProps={overlayProps} />
        </div>
      )}
    </div>
  );
}

function PropEditor({
  overlay,
  overlayProps,
}: {
  overlay: (typeof overlays)[number];
  overlayProps: Record<string, any>;
}) {
  const defs = overlay.props;
  if (!defs) return null;

  return (
    <div className="pt-2 space-y-1.5">
      {defs.map((prop) => (
        <PropInput
          key={prop.key}
          prop={prop}
          overlay={overlay}
          value={overlayProps[prop.key] ?? prop.default}
          onChange={(val) => store.setOverlayProp(overlay.id, prop.key, val)}
        />
      ))}
    </div>
  );
}

function PropInput({
  prop,
  overlay,
  value,
  onChange,
}: {
  prop: PropDefinition;
  overlay: (typeof overlays)[number];
  value: any;
  onChange: (val: any) => void;
}) {
  const [actionCapturing, setActionCapturing] = useState(false);

  const actionBindKey = useMemo(() => {
    const prefix = prop.type === "button" ? "__action__" : "__prop_toggle__";
    return Object.entries(store.getState().keybinds).find(
      ([, v]) => v === `${prefix}:${overlay.id}:${prop.key}`
    )?.[0] ?? null;
  }, [prop.type, prop.key, overlay.id]);

  const handleActionKeyCapture = useCallback(
    (e: React.KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (actionCapturing) {
        const shortcut = eventToShortcut(e);
        if (!shortcut) return;
        const prefix = prop.type === "button" ? "__action__" : "__prop_toggle__";
        store.setKeybind(shortcut, `${prefix}:${overlay.id}:${prop.key}`);
        setActionCapturing(false);
      }
    },
    [actionCapturing, overlay.id, prop.key, prop.type]
  );

  return (
    <div className="flex items-center gap-2">
      <label className="text-[10px] text-zinc-500 w-16 shrink-0">{prop.label}</label>
      {prop.type === "string" && (
        <input
          type="text"
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
          className="h-7 bg-zinc-800 rounded text-xs text-zinc-300 px-2 border border-zinc-700 focus:outline-none focus:border-zinc-500 flex-1"
        />
      )}
      {prop.type === "number" && (
        <input
          type="number"
          value={value ?? 0}
          min={prop.min}
          max={prop.max}
          step={prop.step}
          onChange={(e) => onChange(Number(e.target.value))}
          className="h-7 bg-zinc-800 rounded text-xs text-zinc-300 px-2 border border-zinc-700 focus:outline-none focus:border-zinc-500 w-20"
        />
      )}
      {prop.type === "boolean" && (
        <>
          <button
            onClick={() => onChange(!value)}
            className={`w-8 h-4 rounded-full transition-colors relative ${
              value ? "bg-emerald-600" : "bg-zinc-700"
            }`}
          >
            <div
              className={`w-3 h-3 rounded-full bg-white absolute top-0.5 transition-transform ${
                value ? "translate-x-4" : "translate-x-0.5"
              }`}
            />
          </button>
          <div className="flex items-center gap-1">
            <input
              readOnly
              value={actionCapturing ? "..." : formatShortcut(actionBindKey ?? "")}
              placeholder="key"
              onFocus={() => setActionCapturing(true)}
              onBlur={() => setTimeout(() => setActionCapturing(false), 200)}
              onKeyDown={handleActionKeyCapture}
              className="w-14 h-7 bg-zinc-800 rounded text-[10px] text-center text-zinc-300 border border-zinc-700 focus:outline-none focus:border-zinc-500 cursor-pointer"
            />
            {actionBindKey && (
              <button
                onClick={() => store.setKeybind(actionBindKey, null)}
                className="text-zinc-600 hover:text-zinc-400 text-xs"
              >
                &times;
              </button>
            )}
          </div>
        </>
      )}
      {prop.type === "color" && (
        <input
          type="color"
          value={value ?? "#000000"}
          onChange={(e) => onChange(e.target.value)}
          className="h-7 w-10 bg-zinc-800 rounded border border-zinc-700 cursor-pointer"
        />
      )}
      {prop.type === "select" && prop.options && (
        <select
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
          className="h-7 bg-zinc-800 rounded text-xs text-zinc-300 px-1 border border-zinc-700 focus:outline-none focus:border-zinc-500 flex-1"
        >
          {prop.options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      )}
      {prop.type === "button" && (
        <>
          <button
            onClick={() => executeAction(overlay.id, prop.key)}
            className="h-7 px-3 rounded bg-zinc-700 hover:bg-zinc-600 text-xs text-zinc-200 transition-colors"
          >
            {prop.label}
          </button>
          <div className="flex items-center gap-1">
            <input
              readOnly
              value={actionCapturing ? "..." : formatShortcut(actionBindKey ?? "")}
              placeholder="key"
              onFocus={() => setActionCapturing(true)}
              onBlur={() => setTimeout(() => setActionCapturing(false), 200)}
              onKeyDown={handleActionKeyCapture}
              className="w-14 h-7 bg-zinc-800 rounded text-[10px] text-center text-zinc-300 border border-zinc-700 focus:outline-none focus:border-zinc-500 cursor-pointer"
            />
            {actionBindKey && (
              <button
                onClick={() => store.setKeybind(actionBindKey, null)}
                className="text-zinc-600 hover:text-zinc-400 text-xs"
              >
                &times;
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function TransitionKeybind({ state }: { state: AppState }) {
  const [capturing, setCapturing] = useState(false);
  const bindKey = Object.entries(state.keybinds).find(([, v]) => v === "__transition__")?.[0] ?? null;

  const handleKeyCapture = useCallback(
    (e: React.KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (capturing) {
        const shortcut = eventToShortcut(e);
        if (!shortcut) return;
        store.setKeybind(shortcut, "__transition__");
        setCapturing(false);
      }
    },
    [capturing]
  );

  return (
    <div className="flex items-center gap-1.5">
      <span className="text-[10px] text-zinc-500">Key:</span>
      <input
        readOnly
        value={capturing ? "..." : formatShortcut(bindKey ?? "")}
        placeholder="–"
        onFocus={() => setCapturing(true)}
        onBlur={() => setTimeout(() => setCapturing(false), 200)}
        onKeyDown={handleKeyCapture}
        className="w-14 h-6 bg-zinc-800 rounded text-[10px] text-center text-zinc-300 border border-zinc-700 focus:outline-none focus:border-zinc-500 cursor-pointer"
      />
      {bindKey && (
        <button
          onClick={() => store.setKeybind(bindKey, null)}
          className="text-zinc-600 hover:text-zinc-400 text-xs"
        >
          &times;
        </button>
      )}
    </div>
  );
}
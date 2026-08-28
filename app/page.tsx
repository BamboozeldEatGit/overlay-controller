"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useSyncExternalStore } from "react";
import { store, type AppState } from "@/lib/store";
import { overlays, overlayImports } from "@/user/overlays/registry";

type ConnectionStatus = "connecting" | "connected" | "disconnected";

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

export default function Home() {
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [status, setStatus] = useState<ConnectionStatus>("connecting");

  useEffect(() => {
    async function check() {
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
    check();
    const interval = setInterval(check, 10000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const action = state.keybinds[e.key];
      if (!action) return;
      if (action === "__transition__") {
        store.transitionToLive();
      } else if (action.startsWith("__action__:")) {
        const parts = action.split(":");
        if (parts.length === 3) {
          const overlay = overlays.find((o) => o.id === parts[1]);
          const propDef = overlay?.props?.find((p) => p.key === parts[2]);
          if (propDef?.action) {
            const previewProps = store.getState().previewOverlayProps[parts[1]] ?? {};
            switch (propDef.action.type) {
              case "increment":
                for (const target of propDef.action.targets ?? []) {
                  const current = previewProps[target] ?? 0;
                  store.setOverlayProp(parts[1], target, current + (propDef.action.by ?? 1));
                }
                break;
              case "set":
                for (const target of propDef.action.targets ?? []) {
                  store.setOverlayProp(parts[1], target, propDef.action.value);
                }
                break;
              case "cycle": {
                const steps = propDef.action.steps;
                if (steps?.length) {
                  const idx = steps.findIndex((s) =>
                    Object.entries(s).every(([k, v]) => previewProps[k] === v)
                  );
                  const next = steps[(idx + 1) % steps.length];
                  for (const [k, v] of Object.entries(next)) store.setOverlayProp(parts[1], k, v);
                }
                break;
              }
            }
          }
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
        <div className="flex items-center gap-3">
          <div
            className={`w-2.5 h-2.5 rounded-full ${
              status === "connected"
                ? "bg-green-500"
                : status === "connecting"
                ? "bg-yellow-500"
                : "bg-red-500"
            }`}
          />
          <span className="text-sm text-zinc-100">Dashboard</span>
        </div>
        <div className="flex items-center gap-3">
          <a href="/controls" className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors">
            Controls
          </a>
          <a href="/inputs" className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors">
            {state.broadcastMode === "obs" ? "Scenes" : "Inputs"}
          </a>
          <a href="/streamout" className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors">
            Stream Output &rarr;
          </a>
          <a href="/settings" className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors">
            Settings
          </a>
        </div>
      </header>

      <main className="flex-1 p-6 overflow-y-auto">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-xl font-semibold">Overlays</h1>
          <button
            onClick={() => store.transitionToLive()}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 font-semibold text-xs transition-colors"
          >
            ▶ TRANSITION ALL
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {overlays.map((overlay) => (
            <OverlayCard
              key={overlay.id}
              overlay={overlay}
              enabled={state.preview.find((s) => s.id === overlay.id)?.enabled ?? false}
              bindKey={Object.entries(state.keybinds).find(([, v]) => v === overlay.id)?.[0] ?? null}
            />
          ))}
        </div>
      </main>
    </div>
  );
}

function OverlayCard({
  overlay,
  enabled,
  bindKey,
}: {
  overlay: (typeof overlays)[number];
  enabled: boolean;
  bindKey: string | null;
}) {
  const [Component, setComponent] = useState<React.ComponentType | null>(null);
  const [capturing, setCapturing] = useState(false);
  const switchRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const imp = overlayImports[overlay.id];
    if (imp) imp().then((mod) => setComponent(() => mod.default));
  }, [overlay.id]);

  useEffect(() => {
    if (!capturing) return;
    function onKey(e: KeyboardEvent) {
      e.preventDefault();
      store.setKeybind(e.key, overlay.id);
      setCapturing(false);
      switchRef.current?.focus();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [capturing, overlay.id]);

  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900 overflow-hidden">
      <div className="relative aspect-video bg-zinc-800 overflow-hidden">
        {Component ? (
          <div className="absolute inset-0">
            <Component />
          </div>
        ) : (
          <div className="flex items-center justify-center h-full text-zinc-600 text-sm">
            Loading...
          </div>
        )}
        <div className="absolute top-1.5 right-1.5 flex gap-1">
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-black/50 text-zinc-300">
            {overlay.position}
          </span>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-black/50 text-zinc-300">
            P{overlay.priority}
          </span>
        </div>
      </div>
      <div className="p-3 border-t border-zinc-800">
        <div className="flex items-center gap-3">
          <div className="relative shrink-0">
            <button
              ref={switchRef}
              onClick={() => {
                if (capturing) return;
                store.togglePreview(overlay.id);
              }}
              onDoubleClick={() => setCapturing(true)}
              className={`w-8 h-5 rounded-full transition-colors relative ${
                enabled ? "bg-emerald-600" : "bg-zinc-700"
              }`}
            >
              <div
                className={`w-3.5 h-3.5 rounded-full bg-white absolute top-0.5 flex items-center justify-center transition-transform ${
                  enabled ? "translate-x-4" : "translate-x-0.5"
                }`}
              >
                {capturing ? (
                  <span className="text-[6px] font-bold text-zinc-800">?</span>
                ) : bindKey ? (
                  <span className="text-[6px] font-bold text-zinc-800">{bindKey.toUpperCase()}</span>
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
          <div className="flex-1 min-w-0">
            <h2 className="font-medium text-sm">{overlay.name}</h2>
            <p className="text-xs text-zinc-500 mt-0.5 truncate">{overlay.description}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

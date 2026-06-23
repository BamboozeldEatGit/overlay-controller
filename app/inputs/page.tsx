"use client";

import { useEffect, useState, useCallback, useSyncExternalStore, useRef } from "react";
import { store, type AppState, type InputOverlayConfig } from "@/lib/store";
import { overlays, overlayMap } from "@/overlays/registry";
import { fetchVmixState, type VmixInput } from "@/lib/vmix";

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
  previousLiveOverlayProps: {},
};
const getServerSnapshot = () => serverSnapshot;

export default function InputsPage() {
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [vmixInputs, setVmixInputs] = useState<VmixInput[]>([]);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [status, setStatus] = useState<"connecting" | "connected" | "disconnected">("connecting");

  const refresh = useCallback(async () => {
    try {
      const vmix = await fetchVmixState();
      setVmixInputs(vmix.inputs);
      setActiveKey(vmix.activeInputKey);
      setStatus("connected");
    } catch {
      setStatus("disconnected");
    }
  }, []);

  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, 5000);
    return () => clearInterval(interval);
  }, [refresh]);

  const selectedInput = vmixInputs.find((i) => i.key === selectedKey) ?? null;
  const config: InputOverlayConfig | undefined = selectedKey
    ? state.inputOverlayConfigs[selectedKey]
    : undefined;

  function saveConfig(c: InputOverlayConfig) {
    if (selectedKey) store.setInputOverlayConfig(selectedKey, { ...config, ...c });
  }

  function clearConfig() {
    if (selectedKey) store.setInputOverlayConfig(selectedKey, null);
  }

  return (
    <div className="flex flex-col h-full bg-zinc-950 text-zinc-100">
      <header className="flex items-center justify-between px-4 h-12 border-b border-zinc-800 bg-zinc-900 shrink-0">
        <div className="flex items-center gap-4">
          <div className={`w-2.5 h-2.5 rounded-full ${status === "connected" ? "bg-green-500" : status === "connecting" ? "bg-yellow-500" : "bg-red-500"}`} />
          <a href="/" className="text-sm text-zinc-500 hover:text-zinc-300 transition-colors">Dashboard</a>
          <a href="/controls" className="text-sm text-zinc-500 hover:text-zinc-300 transition-colors">Controls</a>
          <span className="text-sm text-zinc-100">Inputs</span>
          <a href="/streamout" className="text-sm text-zinc-500 hover:text-zinc-300 transition-colors">Stream Output &rarr;</a>
        </div>
      </header>

      <main className="flex-1 flex min-h-0">
        <div className="w-80 border-r border-zinc-800 overflow-y-auto shrink-0">
          <div className="p-3 text-xs text-zinc-500 font-medium border-b border-zinc-800">
            vMix Inputs ({vmixInputs.length})
          </div>
          {vmixInputs.map((input) => {
            const hasConfig = !!state.inputOverlayConfigs[input.key];
            return (
              <button
                key={input.key}
                onClick={() => setSelectedKey(input.key === selectedKey ? null : input.key)}
                className={`w-full flex items-center gap-2 px-3 py-2 text-left text-xs transition-colors border-b border-zinc-800/50 hover:bg-zinc-800 ${
                  input.key === selectedKey ? "bg-zinc-800" : ""
                }`}
              >
                <div className={`w-2 h-2 rounded-full shrink-0 ${input.key === activeKey ? "bg-green-500" : "bg-zinc-700"}`} />
                <span className="text-zinc-500 w-6 shrink-0">#{input.number}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-zinc-200">{input.title}</div>
                  <div className="text-zinc-600 truncate">{input.type}</div>
                </div>
                {input.key === activeKey && (
                  <span className="text-[9px] px-1 py-0.5 rounded bg-green-900/50 text-green-400 shrink-0">LIVE</span>
                )}
                {hasConfig && (
                  <span className="text-[9px] px-1 py-0.5 rounded bg-amber-900/50 text-amber-400 shrink-0">CFG</span>
                )}
                <a
                  href={`/${input.number}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[9px] px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-400 shrink-0 transition-colors"
                  title="Open this input's stream output in a new tab"
                >
                  SO
                </a>
              </button>
            );
          })}
          {vmixInputs.length === 0 && status === "connected" && (
            <div className="p-3 text-xs text-zinc-600">No inputs found</div>
          )}
          {status === "disconnected" && (
            <div className="p-3 text-xs text-red-500">vMix not connected</div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {!selectedInput && (
            <div className="flex items-center justify-center h-full text-zinc-600 text-sm">
              Select a vMix input to configure overlays
            </div>
          )}
          {selectedInput && (
            <div>
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="text-lg font-semibold">{selectedInput.title}</h2>
                    <p className="text-xs text-zinc-500">#{selectedInput.number} &middot; {selectedInput.type}{selectedInput.key === activeKey ? " &middot; LIVE" : ""}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-zinc-500">Auto-apply</span>
                      <button
                        onClick={() => saveConfig({ overlays: config?.overlays ?? {}, autoApply: config?.autoApply === false ? true : false, transitionDelay: config?.transitionDelay ?? 0 })}
                        className={`w-8 h-4 rounded-full transition-colors relative ${
                          config?.autoApply !== false ? "bg-emerald-600" : "bg-zinc-700"
                        }`}
                      >
                        <div
                          className={`w-3 h-3 rounded-full bg-white absolute top-0.5 transition-transform ${
                            config?.autoApply !== false ? "translate-x-4" : "translate-x-0.5"
                          }`}
                        />
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-zinc-500">Delay (ms)</span>
                      <input
                        type="number"
                        min={0}
                        max={5000}
                        step={100}
                        value={config?.transitionDelay ?? 0}
                        onChange={(e) => saveConfig({ overlays: config?.overlays ?? {}, autoApply: config?.autoApply ?? true, transitionDelay: Math.max(0, parseInt(e.target.value) || 0) })}
                        className="h-7 bg-zinc-800 rounded text-xs text-zinc-300 px-2 border border-zinc-700 focus:outline-none focus:border-zinc-500 w-16"
                      />
                    </div>
                    <button
                      onClick={clearConfig}
                      className="px-3 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-400 transition-colors"
                    >
                      Clear Config
                    </button>
                  </div>
                </div>

              <div className="space-y-2">
                {overlays.map((overlay) => {
                  const overlayEntry = config?.overlays?.[overlay.id];
                  const mode: "show" | "hide" | null = overlayEntry === undefined ? null : overlayEntry.enabled ? "show" : "hide";
                  const overlayProps = overlayEntry?.props ?? {};

                  function setMode(m: "show" | "hide" | null) {
                    const next = { ...(config?.overlays ?? {}) };
                    if (m === null) {
                      delete next[overlay.id];
                    } else {
                      next[overlay.id] = { enabled: m === "show", props: m === "show" ? overlayProps : {} };
                    }
                    saveConfig({ overlays: next });
                  }

                  function setProp(key: string, value: any) {
                    const next = { ...(config?.overlays ?? {}) };
                    next[overlay.id] = { enabled: true, props: { ...overlayProps, [key]: value } };
                    saveConfig({ overlays: next });
                  }

                  return (
                    <div key={overlay.id} className="rounded-lg border border-zinc-800 bg-zinc-900">
                      <div className="flex items-center gap-3 px-3 py-2">
                        <select
                          value={mode ?? ""}
                          onChange={(e) => setMode(e.target.value === "" ? null : (e.target.value as "show" | "hide"))}
                          className={`h-7 rounded text-[10px] px-1 border focus:outline-none ${
                            mode === "show"
                              ? "bg-emerald-900/30 border-emerald-700 text-emerald-400"
                              : mode === "hide"
                              ? "bg-red-900/30 border-red-700 text-red-400"
                              : "bg-zinc-800 border-zinc-700 text-zinc-500"
                          }`}
                        >
                          <option value="">—</option>
                          <option value="show">Show</option>
                          <option value="hide">Hide</option>
                        </select>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium">{overlay.name}</div>
                          <div className="text-[10px] text-zinc-500">{overlay.position} &middot; P{overlay.priority}{mode === "hide" ? " &middot; hidden" : ""}</div>
                        </div>
                      </div>

                      {mode === "show" && overlay.props && overlay.props.length > 0 && (
                        <div className="px-3 pb-2 border-t border-zinc-800 pt-2 space-y-1.5">
                          {overlay.props.map((prop) => {
                            if (prop.type === "button") return null;
                            const propValue = overlayProps[prop.key] ?? prop.default;
                            return (
                              <div key={prop.key} className="flex items-center gap-2">
                                <label className="text-[10px] text-zinc-500 w-16 shrink-0">{prop.label}</label>
                                {prop.type === "string" && (
                                  <input type="text" value={propValue ?? ""} onChange={(e) => setProp(prop.key, e.target.value)} className="h-7 bg-zinc-800 rounded text-xs text-zinc-300 px-2 border border-zinc-700 focus:outline-none focus:border-zinc-500 flex-1" />
                                )}
                                {prop.type === "number" && (
                                  <input type="number" value={propValue ?? 0} min={prop.min} max={prop.max} step={prop.step} onChange={(e) => setProp(prop.key, Number(e.target.value))} className="h-7 bg-zinc-800 rounded text-xs text-zinc-300 px-2 border border-zinc-700 focus:outline-none focus:border-zinc-500 w-20" />
                                )}
                                {prop.type === "boolean" && (
                                  <button onClick={() => setProp(prop.key, !propValue)} className={`w-8 h-4 rounded-full transition-colors relative ${propValue ? "bg-emerald-600" : "bg-zinc-700"}`}>
                                    <div className={`w-3 h-3 rounded-full bg-white absolute top-0.5 transition-transform ${propValue ? "translate-x-4" : "translate-x-0.5"}`} />
                                  </button>
                                )}
                                {prop.type === "color" && (
                                  <input type="color" value={propValue ?? "#000000"} onChange={(e) => setProp(prop.key, e.target.value)} className="h-7 w-10 bg-zinc-800 rounded border border-zinc-700 cursor-pointer" />
                                )}
                                {prop.type === "select" && prop.options && (
                                  <select value={propValue ?? ""} onChange={(e) => setProp(prop.key, e.target.value)} className="h-7 bg-zinc-800 rounded text-xs text-zinc-300 px-1 border border-zinc-700 focus:outline-none focus:border-zinc-500 flex-1">
                                    {prop.options.map((opt) => (
                                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                                    ))}
                                  </select>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {config && Object.keys(config.overlays).length > 0 && (
                <div className="mt-4 flex justify-end">
                  <button
                    onClick={() => {
                      if (selectedKey) store.applyInputOverlayConfig(selectedKey);
                    }}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 font-semibold text-xs transition-colors"
                  >
                    ▶ Apply &amp; Transition Now
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

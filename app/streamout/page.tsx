"use client";

import { useEffect, useState, useRef } from "react";
import { overlays, overlayImports, type AnimationPhase } from "@/overlays/registry";
import { useVmixAutoApply } from "@/lib/useVmixAutoApply";

const STORAGE_KEY = "vmix-ov-state-v2";

interface OverlayState {
  id: string;
  enabled: boolean;
  offsetX: number;
  offsetY: number;
}

interface AnimOverlay extends OverlayState {
  phase: AnimationPhase;
}

const defaultLive: OverlayState[] = overlays.map((o) => ({
  id: o.id,
  enabled: true,
  offsetX: 0,
  offsetY: 0,
}));

function readLive(): OverlayState[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return (parsed.live ?? defaultLive) as OverlayState[];
    }
  } catch {}
  return defaultLive.map((s) => ({ ...s }));
}

function readLiveOverlayProps(): Record<string, Record<string, any>> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return parsed.liveOverlayProps ?? {};
    }
  } catch {}
  return {};
}

function OverlayAnim({ phase, offsetX, offsetY, zIndex, children }: {
  phase: AnimationPhase;
  offsetX: number;
  offsetY: number;
  zIndex: number;
  children: React.ReactNode;
}) {
  const [revealed, setRevealed] = useState(phase !== "entering");

  useEffect(() => {
    if (phase === "entering" && !revealed) {
      const raf = requestAnimationFrame(() => setRevealed(true));
      return () => cancelAnimationFrame(raf);
    }
  }, [phase, revealed]);

  const isLeaving = phase === "leaving";
  const show = !isLeaving && revealed;

  return (
    <div
      className="absolute inset-0"
      style={{
        zIndex,
        transform: `translate(${offsetX}px, ${offsetY}px)`,
      }}
    >
      <div
        className="absolute inset-0"
        style={{
          opacity: isLeaving ? 0 : show ? 1 : 0,
          filter: isLeaving ? "blur(8px)" : show ? "blur(0px)" : "blur(12px)",
          transform: isLeaving ? "translateY(30px)" : "translateY(0)",
          transition: isLeaving
            ? "opacity 0.35s ease-in, filter 0.35s ease-in, transform 0.35s ease-in"
            : "opacity 1.2s cubic-bezier(0.4, 0, 0.2, 1), filter 1.2s cubic-bezier(0.4, 0, 0.2, 1)",
        }}
      >
        {children}
      </div>
    </div>
  );
}

export default function StreamOut() {
  useVmixAutoApply();
  const [live, setLive] = useState(readLive);
  const [liveOverlayProps, setLiveOverlayProps] = useState(readLiveOverlayProps);
  const [transitionKeys, setTransitionKeys] = useState<Record<string, number>>({});
  const [renderQueue, setRenderQueue] = useState<AnimOverlay[]>(() =>
    readLive().filter((s) => s.enabled).map((s) => ({ ...s, phase: "entered" }))
  );
  const bgSet = useRef(false);
  const prevIdsRef = useRef<string[]>(renderQueue.map((s) => s.id));
  const prevLivePropsRef = useRef(liveOverlayProps);

  useEffect(() => {
    if (!bgSet.current) {
      document.body.style.background = "transparent";
      document.documentElement.style.background = "transparent";
      bgSet.current = true;
    }
  }, []);

  useEffect(() => {
    let socket: Awaited<ReturnType<typeof import("socket.io-client")["io"]>> | null = null;
    import("socket.io-client").then(({ io }) => {
      socket = io("http://localhost:3002");
      socket.on("state:update", (newState: any) => {
        if (newState.live) {
          setLive(newState.live.map((s: any) => ({ ...s })));
        }
        if (newState.liveOverlayProps) {
          const prev = prevLivePropsRef.current;
          const next = newState.liveOverlayProps;
          const changed: string[] = [];
          const allIds = new Set([...Object.keys(prev), ...Object.keys(next)]);
          for (const id of allIds) {
            const a = prev[id] ?? {};
            const b = next[id] ?? {};
            if (Object.keys(a).length !== Object.keys(b).length ||
                Object.keys(a).some((k) => a[k] !== b[k])) {
              changed.push(id);
            }
          }
          if (changed.length > 0) {
            setTransitionKeys((ks) => {
              const nextKs = { ...ks };
              for (const id of changed) {
                nextKs[id] = (ks[id] ?? 0) + 1;
              }
              return nextKs;
            });
          }
          prevLivePropsRef.current = next;
          setLiveOverlayProps(next);
        }
      });
    });
    return () => { socket?.disconnect(); };
  }, []);

  useEffect(() => {
    Promise.all(overlays.map((o) => o.import()));
  }, []);

  useEffect(() => {
    const curEnabled = live.filter((s) => s.enabled);
    const curIds = curEnabled.map((s) => s.id);
    const prevIds = prevIdsRef.current;
    if (prevIds.length === 0 && renderQueue.length === 0) {
      const initial = curEnabled.map((s) => ({ ...s, phase: "entered" as const }));
      setRenderQueue(initial);
      prevIdsRef.current = initial.map((s) => s.id);
      return;
    }
    if (prevIds.length === curIds.length && prevIds.every((id, i) => id === curIds[i])) return;

    const prevSet = new Set(prevIds);
    const curSet = new Set(curIds);

    const entering = curEnabled.filter((s) => !prevSet.has(s.id));
    const leavingIds = prevIds.filter((id) => !curSet.has(id));

    if (entering.length === 0 && leavingIds.length === 0) return;

    setRenderQueue((prev) => {
      let next = [...prev];
      for (const id of leavingIds) {
        const cfg = overlays.find((o) => o.id === id);
        const dur = cfg?.animation?.leave ?? 0;
        if (dur > 0) {
          next = next.map((o) => (o.id === id ? { ...o, phase: "leaving" as const } : o));
        } else {
          next = next.filter((o) => o.id !== id);
        }
      }
      for (const s of entering) {
        const cfg = overlays.find((o) => o.id === s.id);
        const dur = cfg?.animation?.enter ?? 0;
        next = next.filter((o) => o.id !== s.id);
        next.push({ ...s, phase: dur > 0 ? "entering" as const : "entered" as const });
      }
      return next;
    });

    for (const id of leavingIds) {
      const cfg = overlays.find((o) => o.id === id);
      const dur = cfg?.animation?.leave ?? 0;
      if (dur > 0) {
        setTimeout(() => {
          setRenderQueue((prev) => prev.filter((o) => o.id !== id));
        }, dur);
      }
    }

    for (const s of entering) {
      const cfg = overlays.find((o) => o.id === s.id);
      const dur = cfg?.animation?.enter ?? 0;
      if (dur > 0) {
        setTimeout(() => {
          setRenderQueue((prev) =>
            prev.map((o) => (o.id === s.id ? { ...o, phase: "entered" as const } : o))
          );
        }, dur);
      }
    }

    prevIdsRef.current = curIds;
  }, [live]);

  const sorted = renderQueue
    .map((s) => ({ state: s, config: overlays.find((o) => o.id === s.id)! }))
    .filter((x) => x.config)
    .sort((a, b) => b.config.priority - a.config.priority);

  const hasContent = sorted.length > 0;

  return (
    <div className="w-screen h-screen relative overflow-hidden" style={{ background: "transparent" }}>
      {sorted.map(({ state: s, config }) => (
        <OverlayAnim
          key={s.id}
          phase={s.phase}
          offsetX={s.offsetX}
          offsetY={s.offsetY}
          zIndex={config.priority}
        >
          <OverlayComponent id={s.id} phase={s.phase} transitionKey={transitionKeys[s.id] ?? 0} props={liveOverlayProps[s.id] ?? {}} />
        </OverlayAnim>
      ))}
      {!hasContent && (
        <div className="absolute bottom-2 left-1/2 -translate-x-1/2 text-[10px] text-white/20">
          vMix Overlay Stream — no overlays active
        </div>
      )}
    </div>
  );
}

function OverlayComponent({ id, phase, transitionKey, props }: { id: string; phase: AnimationPhase; transitionKey: number; props: Record<string, any> }) {
  const [Component, setComponent] = useState<React.ComponentType<any> | null>(null);

  useEffect(() => {
    const imp = overlayImports[id];
    if (imp) imp().then((mod) => setComponent(() => mod.default));
  }, [id]);

  if (!Component) return null;
  return <Component phase={phase} transitionKey={transitionKey} {...props} />;
}

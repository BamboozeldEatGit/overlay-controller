"use client";

import { useEffect, useState, useRef } from "react";
import { overlays, overlayImports } from "@/overlays/registry";

const STORAGE_KEY = "vmix-ov-state-v2";

const defaultLive = overlays.map((o) => ({
  id: o.id,
  enabled: true,
  offsetX: 0,
  offsetY: 0,
}));

function readLive() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return (parsed.live ?? defaultLive) as typeof defaultLive;
    }
  } catch {}
  return defaultLive.map((s) => ({ ...s }));
}

export default function StreamOut() {
  const [live, setLive] = useState(readLive);
  const bgSet = useRef(false);

  useEffect(() => {
    if (!bgSet.current) {
      document.body.style.background = "transparent";
      document.documentElement.style.background = "transparent";
      bgSet.current = true;
    }
  }, []);

  useEffect(() => {
    setLive(readLive());
    let socket: Awaited<ReturnType<typeof import("socket.io-client")["io"]>> | null = null;
    import("socket.io-client").then(({ io }) => {
      socket = io("http://localhost:3002");
      socket.on("state:update", (newState: { live: typeof defaultLive }) => {
        setLive(newState.live.map((s) => ({ ...s })));
      });
    });
    return () => { socket?.disconnect(); };
  }, []);

  useEffect(() => {
    Promise.all(overlays.map((o) => o.import()));
  }, []);

  const enabled = live.filter((s) => s.enabled);
  const sorted = enabled
    .map((s) => ({ state: s, config: overlays.find((o) => o.id === s.id)! }))
    .filter((x) => x.config)
    .sort((a, b) => b.config.priority - a.config.priority);

  const hasContent = sorted.length > 0;

  return (
    <div className="w-screen h-screen relative overflow-hidden" style={{ background: "transparent" }}>
      {sorted.map(({ state: s, config }) => (
        <div
          key={s.id}
          className="absolute inset-0"
          style={{
            zIndex: config.priority,
            transform: `translate(${s.offsetX}px, ${s.offsetY}px)`,
          }}
        >
          <OverlayComponent id={s.id} />
        </div>
      ))}
      {!hasContent && (
        <div className="absolute bottom-2 left-1/2 -translate-x-1/2 text-[10px] text-white/20">
          vMix Overlay Stream — no overlays active
        </div>
      )}
    </div>
  );
}

function OverlayComponent({ id }: { id: string }) {
  const [Component, setComponent] = useState<React.ComponentType | null>(null);

  useEffect(() => {
    const imp = overlayImports[id];
    if (imp) imp().then((mod) => setComponent(() => mod.default));
  }, [id]);

  if (!Component) return null;
  return <Component />;
}

"use client";

import { useEffect, useState } from "react";
import { overlayImports, positionStyles, type OverlayPosition } from "@/overlays/registry";

type ConnectionStatus = "connecting" | "connected" | "disconnected";

interface OverlayMeta {
  id: string;
  name: string;
  description: string;
  position: OverlayPosition;
  priority: number;
}

export default function Home() {
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const [overlays, setOverlays] = useState<OverlayMeta[]>([]);

  useEffect(() => {
    async function connect() {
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
    fetch("/api/overlays")
      .then((r) => r.json())
      .then(setOverlays)
      .catch(() => {});
  }, []);

  return (
    <div className="flex flex-col h-full bg-zinc-950 text-zinc-100">
      <header className="flex items-center justify-between px-4 h-12 border-b border-zinc-800 bg-zinc-900">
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
          <a
            href="/controls"
            className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors"
          >
            Controls
          </a>
          <a
            href="/streamout"
            className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors"
          >
            Stream Output &rarr;
          </a>
        </div>
      </header>
      <main className="flex-1 p-6">
        <h1 className="text-xl font-semibold mb-6">Overlays</h1>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {overlays.map((overlay) => (
            <OverlayCard key={overlay.id} overlay={overlay} />
          ))}
        </div>
      </main>
    </div>
  );
}

function OverlayCard({ overlay }: { overlay: OverlayMeta }) {
  const [Component, setComponent] = useState<React.ComponentType | null>(null);

  useEffect(() => {
    const imp = overlayImports[overlay.id];
    if (imp) imp().then((mod) => setComponent(() => mod.default));
  }, [overlay.id]);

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
        <h2 className="font-medium text-sm">{overlay.name}</h2>
        <p className="text-xs text-zinc-500 mt-0.5">{overlay.description}</p>
      </div>
    </div>
  );
}

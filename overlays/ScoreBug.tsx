"use client";

import type { AnimationPhase } from "@/overlays/registry";

export default function ScoreBug({ phase }: { phase?: AnimationPhase }) {
  const baseAnim = phase === "entering"
    ? { animation: "slideDownIn 0.5s ease-out forwards" }
    : phase === "leaving"
    ? { animation: "fadeOut 0.35s ease-in forwards" }
    : {};

  return (
    <div className="w-full h-full flex items-start justify-center p-4" style={baseAnim}>
      <div className="flex items-center gap-3 bg-black/70 text-white px-5 py-2 rounded-full shadow-lg">
        <span className="font-bold text-right w-16">HOME</span>
        <span className="text-2xl font-black">3</span>
        <span className="text-xs text-zinc-400">FINAL</span>
        <span className="text-2xl font-black">1</span>
        <span className="font-bold w-16">AWAY</span>
      </div>
    </div>
  );
}

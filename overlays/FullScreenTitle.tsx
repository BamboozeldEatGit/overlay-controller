"use client";

import type { AnimationPhase } from "@/overlays/registry";

export default function FullScreenTitle({ phase }: { phase?: AnimationPhase }) {
  const containerAnim = phase === "entering"
    ? { animation: "scaleIn 0.6s ease-out forwards" }
    : phase === "leaving"
    ? { animation: "scaleOut 0.4s ease-in forwards" }
    : {};

  const contentAnim = phase === "entering"
    ? { animation: "fadeInUp 0.6s ease-out 0.15s both" }
    : {};

  return (
    <div
      className="w-full h-full flex items-center justify-center bg-gradient-to-br from-violet-600 to-indigo-900"
      style={containerAnim}
    >
      <div className="text-center text-white" style={contentAnim}>
        <div className="text-sm tracking-widest uppercase opacity-60 mb-2">
          Live Presentation
        </div>
        <div className="text-4xl font-black">Welcome</div>
        <div className="mt-2 h-1 w-24 mx-auto bg-white/40 rounded" />
        <div className="text-lg mt-3 opacity-80">to the show</div>
      </div>
    </div>
  );
}

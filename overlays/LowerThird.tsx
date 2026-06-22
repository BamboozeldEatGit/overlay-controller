"use client";

import type { AnimationPhase } from "@/overlays/registry";

export default function LowerThird({ phase }: { phase?: AnimationPhase }) {
  const baseAnim = phase === "entering"
    ? { animation: "slideInLeft 0.4s ease-out forwards" }
    : phase === "leaving"
    ? { animation: "fadeOut 0.3s ease-in forwards" }
    : {};

  return (
    <div className="w-full h-full flex items-end p-4" style={baseAnim}>
      <div className="bg-blue-600 text-white px-6 py-3 rounded-r-lg shadow-lg">
        <div className="text-xs opacity-80">SPEAKER</div>
        <div className="text-lg font-bold">John Doe</div>
        <div className="text-sm opacity-90">Software Engineer</div>
      </div>
    </div>
  );
}

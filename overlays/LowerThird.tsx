"use client";

import type { AnimationPhase } from "@/overlays/registry";

interface LowerThirdProps {
  phase?: AnimationPhase;
  label?: string;
  name?: string;
  role?: string;
}

export default function LowerThird({ phase, label = "SPEAKER", name = "John Doe", role = "Software Engineer" }: LowerThirdProps) {
  const baseAnim = phase === "entering"
    ? { animation: "slideInLeft 0.4s ease-out forwards" }
    : phase === "leaving"
    ? { animation: "fadeOut 0.3s ease-in forwards" }
    : {};

  return (
    <div className="w-full h-full flex items-end p-4" style={baseAnim}>
      <div className="bg-blue-600 text-white px-6 py-3 rounded-r-lg shadow-lg">
        <div className="text-xs opacity-80">{label}</div>
        <div className="text-lg font-bold">{name}</div>
        <div className="text-sm opacity-90">{role}</div>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import type { AnimationPhase } from "@/overlays/registry";

interface FullScreenTitleProps {
  phase?: AnimationPhase;
  transitionKey?: number;
  title?: string;
  subtitle?: string;
  label?: string;
  bgStart?: string;
  bgEnd?: string;
  cycleBg?: number;
}

const cycles = [
  { start: "#7c3aed", end: "#312e81" },
  { start: "#dc2626", end: "#7f1d1d" },
  { start: "#059669", end: "#064e3b" },
  { start: "#2563eb", end: "#1e3a5f" },
  { start: "#d97706", end: "#78350f" },
];

export default function FullScreenTitle({
  phase,
  transitionKey = 0,
  title = "Welcome",
  subtitle = "to the show",
  label = "Live Presentation",
  bgStart = "#7c3aed",
  bgEnd = "#312e81",
  cycleBg = 0,
}: FullScreenTitleProps) {
  const [bgCycle, setBgCycle] = useState(0);
  const prevTK = useRef(transitionKey);
  const [fadeKey, setFadeKey] = useState(0);

  useEffect(() => {
    if (transitionKey !== prevTK.current && prevTK.current !== 0) {
      prevTK.current = transitionKey;
      setFadeKey((k) => k + 1);
    }
    prevTK.current = transitionKey;
  }, [transitionKey]);

  useEffect(() => {
    if (cycleBg !== 0) {
      setBgCycle((p) => (p + 1) % cycles.length);
    }
  }, [cycleBg]);

  const cycle = cycles[bgCycle];
  const bg = phase === "entering" || phase === "leaving"
    ? `linear-gradient(135deg, ${bgStart}, ${bgEnd})`
    : `linear-gradient(135deg, ${cycle.start}, ${cycle.end})`;

  const containerAnim = phase === "entering"
    ? { animation: "scaleIn 0.6s ease-out forwards" }
    : phase === "leaving"
    ? { animation: "scaleOut 0.4s ease-in forwards" }
    : {};

  const contentAnim = phase === "entering"
    ? { animation: "fadeInUp 0.6s ease-out 0.15s both" }
    : {};

  const textTransition = fadeKey > 0 && phase === "entered"
    ? { animation: "fadeInUp 0.35s ease-out forwards" }
    : {};

  return (
    <div
      className="w-full h-full flex items-center justify-center"
      style={{ ...containerAnim, background: bg }}
    >
      <div className="text-center text-white" style={contentAnim}>
        <div className="text-sm tracking-widest uppercase opacity-60 mb-2" key={`l-${fadeKey}`} style={textTransition}>
          {label}
        </div>
        <div className="text-4xl font-black" key={`t-${fadeKey}`} style={textTransition}>
          {title}
        </div>
        <div className="mt-2 h-1 w-24 mx-auto bg-white/40 rounded" />
        <div className="text-lg mt-3 opacity-80" key={`s-${fadeKey}`} style={textTransition}>
          {subtitle}
        </div>
      </div>
    </div>
  );
}

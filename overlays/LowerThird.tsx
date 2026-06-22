"use client";

import { useRef, useEffect, useState } from "react";
import type { AnimationPhase } from "@/overlays/registry";

interface LowerThirdProps {
  phase?: AnimationPhase;
  transitionKey?: number;
  label?: string;
  name?: string;
  role?: string;
}

export default function LowerThird({
  phase,
  transitionKey = 0,
  label = "SPEAKER",
  name = "John Doe",
  role = "Software Engineer",
}: LowerThirdProps) {
  const prevTK = useRef(transitionKey);
  const [animLabel, setAnimLabel] = useState(label);
  const [animName, setAnimName] = useState(name);
  const [animRole, setAnimRole] = useState(role);
  const [animating, setAnimating] = useState(false);

  useEffect(() => {
    if (transitionKey !== prevTK.current && prevTK.current !== 0) {
      prevTK.current = transitionKey;
      setAnimating(true);
      const t1 = setTimeout(() => setAnimLabel(label), 0);
      const t2 = setTimeout(() => setAnimName(name), 50);
      const t3 = setTimeout(() => setAnimRole(role), 100);
      const t4 = setTimeout(() => setAnimating(false), 350);
      return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); clearTimeout(t4); };
    }
    prevTK.current = transitionKey;
    setAnimLabel(label);
    setAnimName(name);
    setAnimRole(role);
  }, [transitionKey, label, name, role]);

  const baseAnim = phase === "entering"
    ? { animation: "slideInLeft 0.4s ease-out forwards" }
    : phase === "leaving"
    ? { animation: "fadeOut 0.3s ease-in forwards" }
    : {};

  const fadeStyle = (delay: number) =>
    animating
      ? { animation: `fadeInUp 0.3s ease-out ${delay}ms both` }
      : {};

  return (
    <div className="w-full h-full flex items-end p-4" style={baseAnim}>
      <div className="bg-blue-600 text-white px-6 py-3 rounded-r-lg shadow-lg">
        <div className="text-xs opacity-80" style={fadeStyle(0)}>{animLabel}</div>
        <div className="text-lg font-bold" style={fadeStyle(50)}>{animName}</div>
        <div className="text-sm opacity-90" style={fadeStyle(100)}>{animRole}</div>
      </div>
    </div>
  );
}

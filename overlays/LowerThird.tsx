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

  useEffect(() => {
    if (transitionKey !== prevTK.current && prevTK.current !== 0) {
      prevTK.current = transitionKey;
      const t1 = setTimeout(() => setAnimLabel(label), 0);
      const t2 = setTimeout(() => setAnimName(name), 50);
      const t3 = setTimeout(() => setAnimRole(role), 100);
      return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
    }
    prevTK.current = transitionKey;
    setAnimLabel(label);
    setAnimName(name);
    setAnimRole(role);
  }, [transitionKey, label, name, role]);

  return (
    <div className="w-full h-full flex items-end p-4">
      <div className="bg-blue-600 text-white px-6 py-3 rounded-r-lg shadow-lg">
        <div className="text-xs opacity-80">{animLabel}</div>
        <div className="text-lg font-bold">{animName}</div>
        <div className="text-sm opacity-90">{animRole}</div>
      </div>
    </div>
  );
}

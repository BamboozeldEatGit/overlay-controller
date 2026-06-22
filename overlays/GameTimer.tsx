"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import type { AnimationPhase } from "@/overlays/registry";

interface GameTimerProps {
  phase?: AnimationPhase;
  transitionKey?: number;
  startQuarter?: string;
  startTime?: string;
  useApi?: boolean;
  apiUrl?: string;
}

const heavyFont = { fontFamily: "'Helvetica Neue LT Pro HvEx'", fontWeight: 700 };

export default function GameTimer({
  phase,
  startQuarter: propStartQuarter,
  startTime: propStartTime,
  useApi = true,
  apiUrl = "http://localhost:8080/api/game",
}: GameTimerProps) {
  const [apiData, setApiData] = useState<any>(null);
  const prevApiRef = useRef<string>("");

  const quarter = apiData ? `Q${apiData.quarter}` : (propStartQuarter ?? "Start");
  const clock = apiData ? apiData.clockFormatted.slice(0, 5) : (propStartTime ?? "9:34");

  const fetchApi = useCallback(async () => {
    try {
      const res = await fetch(apiUrl);
      if (!res.ok) return;
      const data = await res.json();
      const s = JSON.stringify({ quarter: data.quarter, clockFormatted: data.clockFormatted });
      if (s !== prevApiRef.current) {
        prevApiRef.current = s;
        setApiData(data);
      }
    } catch {}
  }, [apiUrl]);

  useEffect(() => {
    if (!useApi) return;
    fetchApi();
    const id = window.setInterval(fetchApi, 1000);
    return () => clearInterval(id);
  }, [useApi, fetchApi]);

  const anim: React.CSSProperties =
    phase === "entering" || phase === "entered"
      ? { animation: "industrial-slide-from-top 0.45s cubic-bezier(0.34,1.56,0.64,1) forwards" }
      : phase === "leaving"
      ? { animation: "industrial-leave-top 0.35s ease-in forwards" }
      : {};

  return (
    <div
      className="absolute inline-flex items-center"
      style={{
        top: "clamp(16px,5.9vw,64px)",
        left: "clamp(16px,4.3vw,83px)",
        ...anim,
      }}
    >
      <div
        className="flex items-center justify-center shrink-0"
        style={{ width: "clamp(28px,4.2vw,45px)", height: "clamp(28px,4.2vw,45px)", background: "#000" }}
      >
        <img src="/1v1%20logo%203.png" alt="1v1" style={{ width: "clamp(18px,2.9vw,32px)", height: "auto", display: "block" }} />
      </div>
      <div
        className="flex items-center gap-[clamp(3px,0.4vw,5px)] whitespace-nowrap"
        style={{
          height: "clamp(28px,4.2vw,45px)",
          padding: "0 clamp(4px,0.5vw,8px)",
          background: "#fff",
        }}
      >
        <span style={{ fontSize: "clamp(8px,1.1vw,12px)", letterSpacing: "0.02em", color: "#767676", ...heavyFont }}>{quarter}</span>
        <span style={{ fontSize: "clamp(8px,1.1vw,12px)", letterSpacing: "0.02em", color: "#000", ...heavyFont }}>{clock}</span>
      </div>
    </div>
  );
}

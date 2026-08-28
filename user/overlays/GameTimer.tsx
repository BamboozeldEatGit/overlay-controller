"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import type { AnimationPhase } from "@/user/overlays/registry";

interface GameTimerProps {
  phase?: AnimationPhase;
  transitionKey?: number;
  startQuarter?: string;
  startTime?: string;
  useApi?: boolean;
  apiUrl?: string;
  showReplay?: boolean;
}

const heavyFont = { fontFamily: "'Helvetica Neue LT Pro HvEx'", fontWeight: 700 };

export default function GameTimer({
  phase,
  startQuarter: propStartQuarter,
  startTime: propStartTime,
  useApi = true,
  apiUrl: _apiUrl,
  showReplay = false,
}: GameTimerProps) {
  const [apiData, setApiData] = useState<any>(null);
  const prevApiRef = useRef<string>("");

  const isCountdown = apiData && apiData.status === "countdown" && apiData.countdown?.active;
  const quarter = isCountdown && apiData ? "START" : (apiData ? `Q${apiData.quarter}` : (propStartQuarter ?? "Start"));
  const clock = isCountdown && apiData ? String(apiData.countdown.seconds) : (apiData ? apiData.clockFormatted.slice(0, 5) : (propStartTime ?? "9:34"));

  const fetchApi = useCallback(async () => {
    try {
      const res = await fetch("/user/api/game/delayed");
      if (!res.ok) return;
      const data = await res.json();
      const s = JSON.stringify({ quarter: data.quarter, clockFormatted: data.clockFormatted });
      if (s !== prevApiRef.current) {
        prevApiRef.current = s;
        setApiData(data);
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (!useApi) return;
    fetchApi();
    const id = window.setInterval(fetchApi, 1000);
    return () => clearInterval(id);
  }, [useApi, fetchApi]);

  const timerH = "clamp(28px,4.2vw,45px)";

  return (
    <div
      className="absolute inline-flex items-center"
      style={{
        top: "clamp(16px,5.9vw,64px)",
        left: "clamp(16px,4.3vw,83px)",
      }}
    >
      <div
        className="flex items-center justify-center shrink-0"
        style={{ width: timerH, height: timerH, background: "#000" }}
      >
        <img src="/user/1v1%20logo%203.png" alt="1v1" style={{ width: "clamp(18px,2.9vw,32px)", height: "auto", display: "block" }} />
      </div>
      <div
        className="flex items-center gap-[clamp(2px,0.3vw,5px)] whitespace-nowrap"
        style={{
          height: timerH,
          padding: "0 clamp(4px,0.5vw,8px)",
          background: "#fff",
        }}
      >
        <span style={{ fontSize: "clamp(8px,1.1vw,12px)", letterSpacing: "0.02em", color: "#767676", ...heavyFont }}>{quarter}</span>
        <span style={{ fontSize: "clamp(8px,1.1vw,12px)", letterSpacing: "0.02em", color: "#000", ...heavyFont }}>{clock}</span>
      </div>

      <div
        className="flex items-center justify-center shrink-0 overflow-hidden"
        style={{
          marginLeft: showReplay ? "clamp(3px,0.4vw,6px)" : "0px",
          height: timerH,
          background: "#FF0505",
          padding: "0 5px",
          maxWidth: showReplay ? "clamp(70px,10.6vw,111px)" : "0px",
          opacity: showReplay ? 1 : 0,
          transition: "max-width 0.4s cubic-bezier(0.4,0,0.2,1), opacity 0.3s ease-out, margin-left 0.4s cubic-bezier(0.4,0,0.2,1)",
        }}
      >
        <span className="text-white leading-none whitespace-nowrap" style={{ fontSize: "clamp(14px,2.2vw,20px)", ...heavyFont }}>
          REPLAY
        </span>
      </div>
    </div>
  );
}

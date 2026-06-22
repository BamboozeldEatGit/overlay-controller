"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import type { AnimationPhase } from "@/overlays/registry";

interface ScoreBoardProps {
  phase?: AnimationPhase;
  transitionKey?: number;
  homeTeam?: string;
  awayTeam?: string;
  homeScore?: number;
  awayScore?: number;
  homeColor?: string;
  awayColor?: string;
  quarter?: string;
  gameClock?: string;
  useApi?: boolean;
  apiUrl?: string;
}

interface GameData {
  home: { name: string; score: number };
  away: { name: string; score: number };
  quarter: number;
  clockFormatted: string;
  status: string;
}

function lerp(from: number, to: number, t: number) {
  return Math.round(from + (to - from) * t);
}

function animateValue(from: number, to: number, duration: number, onTick: (v: number) => void) {
  const start = performance.now();
  let frame = requestAnimationFrame(function tick(now) {
    const t = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - t, 3);
    onTick(lerp(from, to, eased));
    if (t < 1) frame = requestAnimationFrame(tick);
  });
  return () => cancelAnimationFrame(frame);
}

const boldFont = { fontFamily: "'Helvetica Neue LT Pro BdEx'", fontWeight: 700 };

export default function ScoreBoard({
  phase,
  transitionKey = 0,
  homeTeam: propHomeTeam,
  awayTeam: propAwayTeam,
  homeScore: propHomeScore,
  awayScore: propAwayScore,
  homeColor = "#0B2E9E",
  awayColor = "#000000",
  quarter: propQuarter,
  gameClock: propGameClock,
  useApi = true,
  apiUrl = "http://localhost:8080/api/game",
}: ScoreBoardProps) {
  const [apiData, setApiData] = useState<GameData | null>(null);
  const [apiKey, setApiKey] = useState(0);
  const prevApiRef = useRef<string>("");

  const homeTeam = apiData ? apiData.home.name : (propHomeTeam ?? "HOME");
  const awayTeam = apiData ? apiData.away.name : (propAwayTeam ?? "AWAY");
  const targetHome = apiData ? apiData.home.score : (propHomeScore ?? 0);
  const targetAway = apiData ? apiData.away.score : (propAwayScore ?? 0);
  const quarter = apiData ? `Q${apiData.quarter}` : (propQuarter ?? "Q1");
  const gameClock = apiData ? apiData.clockFormatted.slice(0, 5) : (propGameClock ?? "12:00");

  const fetchApi = useCallback(async () => {
    try {
      const res = await fetch(apiUrl);
      if (!res.ok) return;
      const data: GameData = await res.json();
      const serialized = JSON.stringify({ home: data.home, away: data.away, quarter: data.quarter, clockFormatted: data.clockFormatted });
      if (serialized !== prevApiRef.current) {
        prevApiRef.current = serialized;
        setApiData(data);
        setApiKey((k) => k + 1);
      }
    } catch {}
  }, [apiUrl]);

  useEffect(() => {
    if (!useApi) return;
    fetchApi();
    const id = window.setInterval(fetchApi, 1000);
    return () => { if (id) clearInterval(id); };
  }, [useApi, fetchApi]);

  const [displayHome, setDisplayHome] = useState(targetHome);
  const [displayAway, setDisplayAway] = useState(targetAway);
  const prevTK = useRef(transitionKey + apiKey);
  const prevHomeRef = useRef(targetHome);
  const prevAwayRef = useRef(targetAway);
  const animCleanup = useRef<(() => void) | null>(null);

  const effectiveTK = transitionKey + apiKey;

  useEffect(() => {
    if (effectiveTK !== prevTK.current && prevTK.current !== 0) {
      prevTK.current = effectiveTK;
      animCleanup.current?.();
      if (targetHome !== prevHomeRef.current) {
        animCleanup.current = animateValue(prevHomeRef.current, targetHome, 400, setDisplayHome);
      }
      if (targetAway !== prevAwayRef.current) {
        animCleanup.current = animateValue(prevAwayRef.current, targetAway, 400, setDisplayAway);
      }
    } else if (effectiveTK === 0 || (effectiveTK !== 0 && prevTK.current === 0)) {
      setDisplayHome(targetHome);
      setDisplayAway(targetAway);
    }
    prevHomeRef.current = targetHome;
    prevAwayRef.current = targetAway;
    return () => animCleanup.current?.();
  }, [effectiveTK, targetHome, targetAway]);

  return (
    <div className="absolute inset-0" style={{ background: "transparent" }}>
      <div
        className="absolute"
        style={{
          bottom: "clamp(40px,6.9vw,100px)",
          left: "50%",
          transform: "translateX(-50%)",
        }}
      >
        <div className="flex flex-col items-start">
          <div className="flex">
            <div
              className="flex items-center"
              style={{
                height: "clamp(56px,8.3vw,90px)",
                width: "clamp(140px,20.8vw,250px)",
                background: homeColor,
              }}
            >
              <div className="flex items-center justify-center h-full flex-1">
                <span className="text-white leading-none" style={{ fontSize: "clamp(28px,4.4vw,48px)", ...boldFont, color: "#fff" }}>
                  {homeTeam}
                </span>
              </div>
              <div
                className="flex items-center justify-center shrink-0 bg-white"
                style={{ width: "clamp(56px,8.3vw,90px)", height: "clamp(56px,8.3vw,90px)" }}
              >
                <span className="text-black leading-none" style={{ fontSize: "clamp(28px,4.4vw,48px)", ...boldFont }}>
                  {displayHome}
                </span>
              </div>
            </div>

            <div
              className="flex items-center"
              style={{
                height: "clamp(56px,8.3vw,90px)",
                width: "clamp(140px,20.8vw,250px)",
                background: awayColor,
              }}
            >
              <div className="flex items-center justify-center h-full flex-1">
                <span className="text-white leading-none" style={{ fontSize: "clamp(28px,4.4vw,48px)", ...boldFont, color: "#fff" }}>
                  {awayTeam}
                </span>
              </div>
              <div
                className="flex items-center justify-center shrink-0 bg-white"
                style={{ width: "clamp(56px,8.3vw,90px)", height: "clamp(56px,8.3vw,90px)" }}
              >
                <span className="text-black leading-none" style={{ fontSize: "clamp(28px,4.4vw,48px)", ...boldFont }}>
                  {displayAway}
                </span>
              </div>
            </div>
          </div>

          <div className="inline-flex items-center">
            <div
              className="flex items-center justify-center shrink-0"
              style={{ width: "clamp(28px,4.2vw,45px)", height: "clamp(28px,4.2vw,45px)", background: "#000" }}
            >
              <img src="/1v1%20logo%203.png" alt="1v1" style={{ width: "clamp(18px,2.9vw,32px)", height: "auto", display: "block" }} />
            </div>
            <div
              className="flex items-center gap-[clamp(2px,0.3vw,5px)] whitespace-nowrap"
              style={{
                height: "clamp(28px,4.2vw,45px)",
                padding: "0 clamp(4px,0.5vw,8px)",
                background: "#fff",
              }}
            >
              <span style={{ fontSize: "clamp(8px,1.1vw,12px)", letterSpacing: "0.02em", color: "#767676", ...boldFont }}>{quarter}</span>
              <span style={{ fontSize: "clamp(8px,1.1vw,12px)", letterSpacing: "0.02em", color: "#000", ...boldFont }}>
                {gameClock}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

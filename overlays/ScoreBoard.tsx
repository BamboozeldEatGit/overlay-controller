"use client";

import { useEffect, useRef, useState } from "react";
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
  startQuarter?: string;
  startTime?: string;
  bgColor?: string;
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
const heavyFont = { fontFamily: "'Helvetica Neue LT Pro HvEx'", fontWeight: 700 };

export default function ScoreBoard({
  phase,
  transitionKey = 0,
  homeTeam = "NYC",
  awayTeam = "SAN",
  homeScore: targetHome = 1,
  awayScore: targetAway = 58,
  homeColor = "#0B2E9E",
  awayColor = "#000000",
  quarter = "Q3",
  gameClock = "07:54",
  startQuarter = "Start",
  startTime = "9:34",
  bgColor = "#FF0505",
}: ScoreBoardProps) {
  const [displayHome, setDisplayHome] = useState(targetHome);
  const [displayAway, setDisplayAway] = useState(targetAway);
  const prevTK = useRef(transitionKey);
  const prevHomeRef = useRef(targetHome);
  const prevAwayRef = useRef(targetAway);
  const animCleanup = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (transitionKey !== prevTK.current && prevTK.current !== 0) {
      prevTK.current = transitionKey;
      animCleanup.current?.();
      if (targetHome !== prevHomeRef.current) {
        animCleanup.current = animateValue(prevHomeRef.current, targetHome, 400, setDisplayHome);
      }
      if (targetAway !== prevAwayRef.current) {
        animCleanup.current = animateValue(prevAwayRef.current, targetAway, 400, setDisplayAway);
      }
    } else if (transitionKey === 0) {
      setDisplayHome(targetHome);
      setDisplayAway(targetAway);
    }
    prevHomeRef.current = targetHome;
    prevAwayRef.current = targetAway;
    return () => animCleanup.current?.();
  }, [transitionKey, targetHome, targetAway]);

  const rootAnim = phase === "entering"
    ? { animation: "overlay-enter-scale 0.6s ease-out forwards" }
    : phase === "leaving"
    ? { animation: "overlay-leave-scale 0.4s ease-in forwards" }
    : {};

  const scoreAnim = transitionKey > 0 && phase === "entered"
    ? { animation: "overlay-enter-fade 0.3s ease-out forwards" }
    : {};

  return (
    <div
      className="absolute inset-0"
      style={{ background: bgColor, ...rootAnim }}
    >
      {/* Timer widget (top-left) */}
      <div
        className="absolute inline-flex items-center"
        style={{ top: "clamp(16px,5.9vw,64px)", left: "clamp(16px,4.3vw,83px)" }}
      >
        <div
          className="flex items-center justify-center shrink-0"
          style={{ width: "clamp(28px,4.2vw,45px)", height: "clamp(28px,4.2vw,45px)", background: "#000" }}
        >
          <LogoIcon size="clamp(18px,2.9vw,32px)" />
        </div>
        <div
          className="flex items-center gap-[clamp(3px,0.4vw,5px)] whitespace-nowrap"
          style={{
            height: "clamp(28px,4.2vw,45px)",
            padding: "0 clamp(4px,0.5vw,8px)",
            background: "#fff",
          }}
        >
          <span className="text-[#767676]" style={{ fontSize: "clamp(8px,1.1vw,12px)", letterSpacing: "0.02em", ...heavyFont }}>{startQuarter}</span>
          <span className="text-black" style={{ fontSize: "clamp(8px,1.1vw,12px)", letterSpacing: "0.02em", ...heavyFont }}>{startTime}</span>
        </div>
      </div>

      {/* Scoreboard (bottom-center) */}
      <div
        className="absolute"
        style={{
          bottom: "clamp(40px,6.9vw,100px)",
          left: "50%",
          transform: "translateX(-50%)",
        }}
      >
        <div className="flex flex-col items-start">
          {/* Teams row */}
          <div className="flex">
            {/* Home team panel */}
            <div
              className="flex items-center justify-between"
              style={{
                height: "clamp(56px,8.3vw,90px)",
                width: "clamp(140px,20.8vw,250px)",
                paddingLeft: "clamp(6px,0.9vw,10px)",
                background: homeColor,
              }}
            >
              <span className="text-white leading-none" style={{ fontSize: "clamp(28px,4.4vw,48px)", ...boldFont }}>{homeTeam}</span>
              <div
                className="flex items-center justify-center shrink-0 bg-white"
                style={{ width: "clamp(56px,8.3vw,90px)", height: "clamp(56px,8.3vw,90px)" }}
              >
                <span className="text-black leading-none" style={{ fontSize: "clamp(28px,4.4vw,48px)", ...boldFont, ...scoreAnim }}>{displayHome}</span>
              </div>
            </div>

            {/* Away team panel */}
            <div
              className="flex flex-row-reverse items-center"
              style={{
                height: "clamp(56px,8.3vw,90px)",
                width: "clamp(140px,20.8vw,250px)",
                background: awayColor,
              }}
            >
              <div
                className="flex items-center justify-center shrink-0 bg-white"
                style={{ width: "clamp(56px,8.3vw,90px)", height: "clamp(56px,8.3vw,90px)" }}
              >
                <span className="text-black leading-none" style={{ fontSize: "clamp(28px,4.4vw,48px)", ...boldFont, ...scoreAnim }}>{displayAway}</span>
              </div>
              <span className="text-white leading-none" style={{ fontSize: "clamp(28px,4.4vw,48px)", padding: "0 clamp(6px,0.9vw,12px)", ...boldFont }}>{awayTeam}</span>
            </div>
          </div>

          {/* Quarter / game clock bar */}
          <div className="inline-flex items-center">
            <div
              className="flex items-center justify-center shrink-0"
              style={{ width: "clamp(28px,4.2vw,45px)", height: "clamp(28px,4.2vw,45px)", background: "#000" }}
            >
              <LogoIcon size="clamp(18px,2.9vw,32px)" />
            </div>
            <div
              className="flex items-center gap-[clamp(2px,0.3vw,5px)] whitespace-nowrap"
              style={{
                height: "clamp(28px,4.2vw,45px)",
                padding: "0 clamp(4px,0.5vw,8px)",
                background: "#fff",
              }}
            >
              <span className="text-[#767676]" style={{ fontSize: "clamp(8px,1.1vw,12px)", letterSpacing: "0.02em", ...heavyFont }}>{quarter}</span>
              <span className="text-black" style={{ fontSize: "clamp(8px,1.1vw,12px)", letterSpacing: "0.02em", ...heavyFont }}>{gameClock}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function LogoIcon({ size }: { size: string }) {
  return (
    <svg
      viewBox="0 0 32 35"
      fill="none"
      style={{ width: size, height: "auto", display: "block" }}
    >
      <rect x="2" y="2" width="28" height="31" rx="3" fill="white" />
      <rect x="2" y="2" width="28" height="31" rx="3" stroke="black" strokeWidth="2" />
      <text x="16" y="24" textAnchor="middle" fontSize="16" fontFamily="'Helvetica Neue LT Pro BdEx'" fontWeight="700" fill="black">
        1v1
      </text>
    </svg>
  );
}

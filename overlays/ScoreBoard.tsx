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
  startTime?: string;
  matchTime?: string;
  homeColor?: string;
  awayColor?: string;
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

export default function ScoreBoard({
  phase,
  transitionKey = 0,
  homeTeam = "NYC",
  awayTeam = "SAN",
  homeScore: targetHome = 1,
  awayScore: targetAway = 58,
  startTime = "Start 9:34",
  matchTime = "Q3 07:54",
  homeColor = "#0B2E9E",
  awayColor = "#000000",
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

  const containerAnim = phase === "entering"
    ? { animation: "overlay-enter-scale 0.6s ease-out forwards" }
    : phase === "leaving"
    ? { animation: "overlay-leave-scale 0.4s ease-in forwards" }
    : {};

  const timerStyle = { fontFamily: "'Helvetica Neue LT Pro HvEx'", fontWeight: 900 };
  const scoreStyle = { fontFamily: "'Helvetica Neue LT Pro BdEx'", fontWeight: 700 };

  const scoreTextAnim = transitionKey > 0 && phase === "entered"
    ? { animation: "overlay-enter-fade 0.3s ease-out forwards" }
    : {};

  return (
    <div
      className="absolute inset-0 overflow-hidden"
      style={{ background: bgColor, ...containerAnim }}
    >
      {/* Top Timer */}
      <div className="absolute flex items-center" style={{ left: 83, top: 64 }}>
        <div className="w-[45px] h-[45px] flex items-center justify-center bg-black shrink-0">
          <LogoIcon />
        </div>
        <div className="h-[45px] flex items-center px-[5px]" style={{ background: "#FFFFFF" }}>
          <span className="text-[12px] tracking-wider uppercase text-black" style={timerStyle}>
            {startTime}
          </span>
        </div>
      </div>

      {/* Scoreboard */}
      <div className="absolute" style={{ left: 710, top: 852 }}>
        <div className="flex">
          {/* Home Team (Blue) */}
          <div className="w-[250px] h-[90px] relative" style={{ background: homeColor }}>
            <span className="absolute text-[48px] leading-none text-white" style={{ left: 10, top: 28, ...scoreStyle }}>{homeTeam}</span>
            <div className="absolute top-0 left-[160px] w-[90px] h-[90px] bg-white flex flex-col items-center justify-center">
              <span className="text-[48px] leading-none text-black" style={{ ...scoreStyle, ...scoreTextAnim }}>{displayHome}</span>
              <LogoIcon small />
            </div>
          </div>

          {/* Away Team (Black) */}
          <div className="w-[250px] h-[90px] relative" style={{ background: awayColor }}>
            <span className="absolute text-[48px] leading-none text-white" style={{ left: 16, top: 28, ...scoreStyle }}>{awayTeam}</span>
            <div className="absolute top-0 left-[160px] w-[90px] h-[90px] bg-white flex flex-col items-center justify-center">
              <span className="text-[48px] leading-none text-black" style={{ ...scoreStyle, ...scoreTextAnim }}>{displayAway}</span>
              <LogoIcon small />
            </div>
          </div>
        </div>

        {/* Sub-timer bar */}
        <div className="flex items-center">
          <div className="w-[45px] h-[45px] flex items-center justify-center bg-black shrink-0">
            <LogoIcon />
          </div>
          <div className="h-[45px] flex items-center px-[5px]" style={{ background: "#FFFFFF" }}>
            <span className="text-[12px] tracking-wider uppercase text-black" style={timerStyle}>
              {matchTime}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function LogoIcon({ small }: { small?: boolean }) {
  const size = small ? { width: 24, height: 26 } : { width: 32, height: 35 };
  return (
    <svg
      viewBox="0 0 32 35"
      fill="none"
      {...size}
      style={{ display: "block" }}
    >
      <rect x="2" y="2" width="28" height="31" rx="3" fill="white" />
      <rect x="2" y="2" width="28" height="31" rx="3" stroke="black" strokeWidth="2" />
      <text
        x="16" y="24"
        textAnchor="middle"
        fontSize="16"
        fontFamily="'Helvetica Neue LT Pro BdEx'"
        fontWeight="700"
        fill="black"
      >
        1v1
      </text>
    </svg>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import type { AnimationPhase } from "@/overlays/registry";

interface ScoreBugProps {
  phase?: AnimationPhase;
  transitionKey?: number;
  homeTeam?: string;
  awayTeam?: string;
  homeScore?: number;
  awayScore?: number;
  status?: string;
  homeScoreUp?: number;
  awayScoreUp?: number;
  scoresReset?: number;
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

export default function ScoreBug({
  phase,
  transitionKey = 0,
  homeTeam = "HOME",
  awayTeam = "AWAY",
  homeScore: targetHome = 3,
  awayScore: targetAway = 1,
  status = "FINAL",
  homeScoreUp = 0,
  awayScoreUp = 0,
  scoresReset = 0,
}: ScoreBugProps) {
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

  const homeUpRef = useRef(homeScoreUp);
  useEffect(() => {
    if (homeScoreUp !== 0 && homeScoreUp !== homeUpRef.current) {
      homeUpRef.current = homeScoreUp;
      setDisplayHome((s) => s + 1);
    }
  }, [homeScoreUp]);

  const awayUpRef = useRef(awayScoreUp);
  useEffect(() => {
    if (awayScoreUp !== 0 && awayScoreUp !== awayUpRef.current) {
      awayUpRef.current = awayScoreUp;
      setDisplayAway((s) => s + 1);
    }
  }, [awayScoreUp]);

  const resetRef = useRef(scoresReset);
  useEffect(() => {
    if (scoresReset !== 0 && scoresReset !== resetRef.current) {
      resetRef.current = scoresReset;
      setDisplayHome(0);
      setDisplayAway(0);
    }
  }, [scoresReset]);

  const baseAnim = phase === "entering"
    ? { animation: "slideDownIn 0.5s ease-out forwards" }
    : phase === "leaving"
    ? { animation: "fadeOut 0.35s ease-in forwards" }
    : {};

  return (
    <div className="w-full h-full flex items-start justify-center p-4" style={baseAnim}>
      <div className="flex items-center gap-3 bg-black/70 text-white px-5 py-2 rounded-full shadow-lg">
        <span className="font-bold text-right w-16">{homeTeam}</span>
        <span className="text-2xl font-black tabular-nums">{displayHome}</span>
        <span className="text-xs text-zinc-400">{status}</span>
        <span className="text-2xl font-black tabular-nums">{displayAway}</span>
        <span className="font-bold w-16">{awayTeam}</span>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import type { AnimationPhase } from "@/overlays/registry";

interface ScoreBugProps {
  phase?: AnimationPhase;
  homeTeam?: string;
  awayTeam?: string;
  homeScore?: number;
  awayScore?: number;
  status?: string;
  homeScoreUp?: number;
  awayScoreUp?: number;
  scoresReset?: number;
}

export default function ScoreBug({
  phase,
  homeTeam = "HOME",
  awayTeam = "AWAY",
  homeScore: initialHome = 3,
  awayScore: initialAway = 1,
  status = "FINAL",
  homeScoreUp = 0,
  awayScoreUp = 0,
  scoresReset = 0,
}: ScoreBugProps) {
  const [homeScore, setHomeScore] = useState(initialHome);
  const [awayScore, setAwayScore] = useState(initialAway);

  useEffect(() => { setHomeScore(initialHome); }, [initialHome]);
  useEffect(() => { setAwayScore(initialAway); }, [initialAway]);

  const homeUpRef = useRef(homeScoreUp);
  useEffect(() => {
    if (homeScoreUp !== 0 && homeScoreUp !== homeUpRef.current) {
      homeUpRef.current = homeScoreUp;
      setHomeScore((s) => s + 1);
    }
  }, [homeScoreUp]);

  const awayUpRef = useRef(awayScoreUp);
  useEffect(() => {
    if (awayScoreUp !== 0 && awayScoreUp !== awayUpRef.current) {
      awayUpRef.current = awayScoreUp;
      setAwayScore((s) => s + 1);
    }
  }, [awayScoreUp]);

  const resetRef = useRef(scoresReset);
  useEffect(() => {
    if (scoresReset !== 0 && scoresReset !== resetRef.current) {
      resetRef.current = scoresReset;
      setHomeScore(0);
      setAwayScore(0);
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
        <span className="text-2xl font-black">{homeScore}</span>
        <span className="text-xs text-zinc-400">{status}</span>
        <span className="text-2xl font-black">{awayScore}</span>
        <span className="font-bold w-16">{awayTeam}</span>
      </div>
    </div>
  );
}

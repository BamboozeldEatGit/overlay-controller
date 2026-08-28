"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { SlotText } from "slot-text/react";
import type { AnimationPhase } from "@/user/overlays/registry";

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
  replay?: boolean;
}

interface FreeThrowData {
  active: boolean;
  playerId: number | null;
  playerName: string;
  side: string;
  total: number;
  taken: number;
  results: boolean[];
  made: number;
}

interface PlayerData {
  name: string;
  number: string;
  score: number;
  fouls: number;
  timeouts: number;
  color: string;
}

interface CountdownData {
  active: boolean;
  seconds: number;
}

interface GameData {
  player1: PlayerData;
  player2: PlayerData;
  quarter: number;
  clockFormatted: string;
  status: string;
  freeThrow: FreeThrowData;
  countdown?: CountdownData;
  clockInterval?: boolean;
}

function shortName(full: string): string {
  const parts = full.trim().split(/\s+/);
  const last = parts.length > 1 ? parts[parts.length - 1] : parts[0];
  return last.slice(0, 3).toUpperCase();
}

const boldFont = { fontFamily: "'Helvetica Neue LT Pro BdEx'", fontWeight: 700 };
const heavyFont = { fontFamily: "'Helvetica Neue LT Pro HvEx'", fontWeight: 800 };
const mediumFont = { fontFamily: "'Helvetica Neue LT Pro'", fontWeight: 500 };

export default function ScoreBoard({
  phase,
  transitionKey = 0,
  homeTeam: propHomeTeam,
  awayTeam: propAwayTeam,
  homeScore: propHomeScore,
  awayScore: propAwayScore,
  homeColor: propHomeColor,
  awayColor: propAwayColor,
  quarter: propQuarter,
  gameClock: propGameClock,
  useApi = true,
  apiUrl: _apiUrl,
  replay = false,
}: ScoreBoardProps) {
  const [apiData, setApiData] = useState<GameData | null>(null);
  const [apiKey, setApiKey] = useState(0);
  const prevApiRef = useRef<string>("");

  const p1 = apiData?.player1;
  const p2 = apiData?.player2;

  const homeTeam = p1 ? shortName(p1.name) : (propHomeTeam ?? "HOME");
  const awayTeam = p2 ? shortName(p2.name) : (propAwayTeam ?? "AWAY");
  const targetHome = p1 ? p1.score : (propHomeScore ?? 0);
  const targetAway = p2 ? p2.score : (propAwayScore ?? 0);
  const homeColor = p1?.color ?? propHomeColor ?? "#0B2E9E";
  const awayColor = p2?.color ?? propAwayColor ?? "#000000";
  const isCountdown = apiData && apiData.status === "countdown" && apiData.countdown?.active;
  const quarter = isCountdown ? "START" : (apiData ? `Q${apiData.quarter}` : (propQuarter ?? "Q1"));
  const gameClock = isCountdown ? String(apiData!.countdown!.seconds) : (apiData ? apiData.clockFormatted.slice(0, 5) : (propGameClock ?? "12:00"));
  const freeThrow = apiData?.freeThrow;
  const isFreeThrow = freeThrow?.active ?? false;

  const fetchApi = useCallback(async () => {
    try {
      const res = await fetch("/user/api/game/delayed");
      if (!res.ok) return;
      const data: GameData = await res.json();
      const serialized = JSON.stringify(data);
      if (serialized !== prevApiRef.current) {
        prevApiRef.current = serialized;
        setApiData(data);
        setApiKey((k) => k + 1);
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (!useApi) return;
    fetchApi();
    const id = window.setInterval(fetchApi, 1000);
    return () => { if (id) clearInterval(id); };
  }, [useApi, fetchApi]);

  const [resumed, setResumed] = useState(false);
  const prevStatusRef = useRef(apiData?.status);

  useEffect(() => {
    if (prevStatusRef.current === "paused" && apiData?.status === "running") {
      setResumed(true);
      const t = setTimeout(() => setResumed(false), 2000);
      return () => clearTimeout(t);
    }
    prevStatusRef.current = apiData?.status;
  }, [apiData?.status]);

  const [ftAnim, setFtAnim] = useState<"none" | "normal-out" | "ft-in" | "ft" | "ft-out" | "normal-in">("none");
  const prevFtRef = useRef(isFreeThrow);

  useEffect(() => {
    const was = prevFtRef.current;
    const is = isFreeThrow;
    prevFtRef.current = is;
    if (!is && was) {
      // free throw just ended on the delayed timeline — hold 4s then exit
      const hold = setTimeout(() => {
        setFtAnim("ft-out");
        const t1 = setTimeout(() => setFtAnim("normal-in"), 350);
        const t2 = setTimeout(() => setFtAnim("none"), 700);
        return () => { clearTimeout(t1); clearTimeout(t2); };
      }, 4000);
      return () => clearTimeout(hold);
    }
    if (is && !was) {
      setFtAnim("normal-out");
      const t1 = setTimeout(() => setFtAnim("ft-in"), 350);
      const t2 = setTimeout(() => setFtAnim("ft"), 700);
      return () => { clearTimeout(t1); clearTimeout(t2); };
    }
  }, [isFreeThrow]);

  const showNormal = ftAnim === "none" || ftAnim === "normal-out" || ftAnim === "normal-in";
  const showFt = ftAnim === "ft" || ftAnim === "ft-in" || ftAnim === "ft-out";
  const normalAnim = ftAnim === "normal-out" ? "ftOut 0.35s ease-out both" : ftAnim === "normal-in" ? "ftIn 0.35s ease-out both" : undefined;
  const ftEnterAnim = ftAnim === "ft-in" ? "ftIn 0.35s ease-out both" : ftAnim === "ft-out" ? "ftOut 0.35s ease-out both" : undefined;

  const ftSide = freeThrow?.side ?? "player1";
  const oppSide = ftSide === "player1" ? "player2" : "player1";
  const shooterName = ftSide === "player1" ? homeTeam : awayTeam;
  const opponentName = ftSide === "player1" ? awayTeam : homeTeam;
  const shooterScore = ftSide === "player1" ? targetHome : targetAway;
  const opponentScore = ftSide === "player1" ? targetAway : targetHome;
  const shooterColor = ftSide === "player1" ? homeColor : awayColor;
  const shooterNum = ftSide === "player1" ? (p1?.number ?? "1") : (p2?.number ?? "2");

  return (
    <div className="absolute inset-0" style={{ background: "transparent" }}>
      {showNormal && (
        <div className="absolute inset-0" style={{ animation: normalAnim }}>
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
                    <SlotText text={String(targetHome)} className="text-black leading-none" style={{ fontSize: "clamp(28px,4.4vw,48px)", ...boldFont }} />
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
                    <SlotText text={String(targetAway)} className="text-black leading-none" style={{ fontSize: "clamp(28px,4.4vw,48px)", ...boldFont }} />
                  </div>
                </div>
              </div>

              <div className="inline-flex items-center">
                <div
                  className="flex items-center justify-center shrink-0"
                  style={{ width: "clamp(28px,4.2vw,45px)", height: "clamp(28px,4.2vw,45px)", background: "#000" }}
                >
                  <img src="/user/1v1%20logo%203.png" alt="1v1" style={{ width: "clamp(18px,2.9vw,32px)", height: "auto", display: "block" }} />
                </div>
                <div
                  className="flex items-center gap-[clamp(2px,0.3vw,5px)] whitespace-nowrap"
                  style={{
                    height: "clamp(28px,4.2vw,45px)",
                    padding: "0 clamp(4px,0.5vw,8px)",
                    background: "#fff",
                  }}
                >
                  <span style={{ fontSize: "clamp(8px,1.1vw,12px)", color: "#767676", ...heavyFont }}>{quarter}</span>
                  <span style={{ fontSize: "clamp(8px,1.1vw,12px)", color: "#000", ...heavyFont }}>
                    {gameClock}
                  </span>
                </div>
                {resumed ? (
                  <div
                    className="flex items-center justify-center shrink-0"
                    style={{
                      height: "clamp(28px,4.2vw,45px)",
                      padding: "0 clamp(6px,0.8vw,12px)",
                      background: "#22C55E",
                      animation: "pauseSlideIn 0.35s ease-out both",
                    }}
                  >
                    <span style={{ fontSize: "clamp(8px,1.1vw,12px)", letterSpacing: "0.05em", color: "#fff", ...boldFont }}>
                      RESUMED
                    </span>
                  </div>
                ) : !replay && !apiData?.clockInterval && apiData?.status === "paused" && (
                  <div
                    className="flex items-center justify-center shrink-0"
                    style={{
                      height: "clamp(28px,4.2vw,45px)",
                      padding: "0 clamp(6px,0.8vw,12px)",
                      background: "#F4D161",
                      transformOrigin: "left center",
                      animation: "pausedSwivelIn 0.4s ease-out both",
                    }}
                  >
                    <span style={{ fontSize: "clamp(8px,1.1vw,12px)", letterSpacing: "0.05em", color: "#000", ...boldFont }}>
                      PAUSED
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {showFt && (
        <div className="absolute inset-0" style={{ animation: ftEnterAnim }}>
          <div
            className="absolute"
            style={{
              bottom: "clamp(40px,6.9vw,100px)",
              left: "50%",
              transform: "translateX(-50%)",
            }}
          >
            <div style={{ width: 500, height: 135, position: "relative" }}>
              <div style={{ position: "absolute", left: 0, top: 0, width: 129, height: 45, background: shooterColor }}>
                <span
                  className="flex items-center justify-center"
                  style={{ width: 88, height: "100%", color: "#fff", fontSize: 24, lineHeight: 1, ...boldFont }}
                >
                  {shooterName}
                </span>
                <div
                  className="absolute top-0 bg-white flex items-center justify-center"
                  style={{ right: 0, width: 45, height: 48 }}
                >
                  <span style={{ color: "#000", fontSize: 20, lineHeight: 1, ...boldFont }}>{shooterNum}</span>
                </div>
              </div>

              <div
                className="absolute flex flex-col"
                style={{ left: 129, top: 0, width: 371, height: 90, background: shooterColor, padding: 10 }}
              >
                <div className="flex items-center justify-between" style={{ width: 351 }}>
                  <span style={{ color: "#fff", fontSize: 20, lineHeight: 1, ...heavyFont }}>FREETHROWS</span>
                  <span style={{ color: "#fff", fontSize: 20, lineHeight: 1, ...mediumFont }}>{shooterName}</span>
                </div>
                <div className="flex items-center gap-[5px]" style={{ marginTop: 10 }}>
                  {Array.from({ length: freeThrow!.total }).map((_, i) => {
                    const isMade = i < freeThrow!.taken ? freeThrow!.results[i] : undefined;
                    return (
                      <div
                        key={i}
                        style={{
                          width: 25,
                          height: 34,
                          background: isMade === true ? "#F4D161" : "transparent",
                          border: isMade === true ? "none" : "5px solid #517AFF",
                        }}
                      />
                    );
                  })}
                </div>
              </div>

              <div
                className="absolute flex items-center"
                style={{ left: 0, top: 45, width: 129, height: 45, background: "#DBDBDB" }}
              >
                <span
                  className="flex items-center justify-center"
                  style={{ width: 88, height: "100%", color: "#000", fontSize: 24, lineHeight: 1, ...boldFont }}
                >
                  {opponentName}
                </span>
                <div
                  className="absolute top-0 bg-white flex items-center justify-center"
                  style={{ right: 0, width: 45, height: 48 }}
                >
                  <span style={{ color: "#000", fontSize: 20, lineHeight: 1, ...boldFont }}>{opponentScore}</span>
                </div>
              </div>

              <div className="absolute flex items-center" style={{ left: 0, top: 90, height: 45 }}>
                <div
                  className="bg-black flex items-center justify-center shrink-0"
                  style={{ width: 45, height: 45 }}
                >
                  <img src="/user/1v1%20logo%203.png" alt="1v1" style={{ width: 32, height: 35, display: "block" }} />
                </div>
                <div
                  className="flex items-center gap-[5px] h-[45px] bg-white px-[5px]"
                  style={{ width: 84 }}
                >
                  <span style={{ color: "#767676", fontSize: 12, lineHeight: 1, ...heavyFont }}>{quarter}</span>
                  <span style={{ color: "#000", fontSize: 12, lineHeight: 1, ...heavyFont }}>{gameClock}</span>
                </div>
                <div className="flex items-center h-[45px] bg-black px-[10px]" style={{ flex: 1 }}>
                  <span style={{ color: "#fff", fontSize: 12, lineHeight: 1, ...heavyFont }}>FREETHROWS:&nbsp;</span>
                  <span style={{ color: "#517AFF", fontSize: 12, lineHeight: 1, ...heavyFont }}>
                    {shooterName} ({freeThrow!.made}/{freeThrow!.total})
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <style
        dangerouslySetInnerHTML={{
          __html:
            "@keyframes pauseSlideIn{from{opacity:0;transform:translateX(12px) scale(0.9)}to{opacity:1;transform:translateX(0) scale(1)}}" +
            "@keyframes pausedSwivelIn{from{opacity:0;transform:perspective(300px) rotateY(-90deg)}to{opacity:1;transform:perspective(300px) rotateY(0)}}" +
            "@keyframes ftOut{from{filter:blur(0);opacity:1;transform:translateY(0)}to{filter:blur(4px);opacity:0;transform:translateY(20px)}}" +
            "@keyframes ftIn{from{filter:blur(4px);opacity:0;transform:translateY(-20px)}to{filter:blur(0);opacity:1;transform:translateY(0)}}",
        }}
      />
    </div>
  );
}



"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import type { AnimationPhase } from "@/user/overlays/registry";

interface PlayerNameCardProps {
  phase?: AnimationPhase;
  transitionKey?: number;
  player?: "player1" | "player2";
  useApi?: boolean;
  firstName?: string;
  lastName?: string;
  number?: string;
  teamLogo?: string;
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

const heavyFont = { fontFamily: "'Helvetica Neue LT Pro HvEx'", fontWeight: 800 };
const boldFont = { fontFamily: "'Helvetica Neue LT Pro BdEx'", fontWeight: 700 };
const condensedFont = { fontFamily: "'Helvetica Neue LT Pro BdCn'", fontWeight: 700 };

export default function PlayerNameCard({
  phase,
  transitionKey = 0,
  player = "player1",
  useApi = true,
  firstName: propFirstName = "FIRSTNAME",
  lastName: propLastName = "LASTNAME",
  number = "##",
  teamLogo = "",
}: PlayerNameCardProps) {
  const prevTK = useRef(transitionKey);
  const [animFirstName, setAnimFirstName] = useState(propFirstName);
  const [animLastName, setAnimLastName] = useState(propLastName);
  const [displayNumber, setDisplayNumber] = useState(number);
  const prevNumberRef = useRef(number);
  const animCleanup = useRef<(() => void) | null>(null);
  const prevApiRef = useRef<string>("");

  const fetchApi = useCallback(async () => {
    try {
      const res = await fetch("/user/api/game/delayed");
      if (!res.ok) return;
      const data = await res.json();
      const p = data[player];
      const name = p?.name ?? "";
      if (name !== prevApiRef.current) {
        prevApiRef.current = name;
        const spaceIdx = name.indexOf(" ");
        if (spaceIdx !== -1) {
          setAnimFirstName(name.slice(0, spaceIdx));
          setAnimLastName(name.slice(spaceIdx + 1));
        } else {
          setAnimFirstName(name);
          setAnimLastName("");
        }
      }
      if (p?.number) setDisplayNumber(p.number);
    } catch {}
  }, [player]);

  useEffect(() => {
    if (!useApi) return;
    fetchApi();
    const id = window.setInterval(fetchApi, 1000);
    return () => clearInterval(id);
  }, [useApi, fetchApi]);

  useEffect(() => {
    if (useApi) return;
    setAnimFirstName(propFirstName);
    setAnimLastName(propLastName);
  }, [useApi, propFirstName, propLastName]);

  // Handle number changes with animation (if numeric) or immediate (if string like "##")
  useEffect(() => {
    if (transitionKey !== prevTK.current && prevTK.current !== 0) {
      prevTK.current = transitionKey;
      animCleanup.current?.();

      const prevNum = prevNumberRef.current;
      const currentNum = number;
      const prevParsed = parseInt(prevNum, 10);
      const currentParsed = parseInt(currentNum, 10);

      if (!isNaN(prevParsed) && !isNaN(currentParsed) && prevParsed !== currentParsed) {
        animCleanup.current = animateValue(prevParsed, currentParsed, 400, (v) => setDisplayNumber(String(v)));
      } else {
        setDisplayNumber(currentNum);
      }

      // Stagger text updates from prop values
      if (!useApi) {
        const t1 = setTimeout(() => setAnimFirstName(propFirstName), 0);
        const t2 = setTimeout(() => setAnimLastName(propLastName), 50);
        return () => { clearTimeout(t1); clearTimeout(t2); animCleanup.current?.(); };
      }
      return () => animCleanup.current?.();
    }
    prevTK.current = transitionKey;
    setDisplayNumber(number);
    prevNumberRef.current = number;
    return () => animCleanup.current?.();
  }, [transitionKey, number, useApi, propFirstName, propLastName]);

  useEffect(() => {
    prevNumberRef.current = number;
  }, [number]);

  // Leaving animation
  if (phase === "leaving") {
    return (
      <div
        className="absolute"
        style={{
          bottom: "clamp(40px,6.9vw,100px)",
          left: "clamp(16px,4.3vw,83px)",
          animation: "pnCardLeave 0.35s ease-in both",
        }}
      >
        <CardContent firstName={animFirstName} lastName={animLastName} number={displayNumber} teamLogo={teamLogo} />
      </div>
    );
  }

  return (
    <div
      className="absolute"
      style={{
        bottom: "clamp(40px,6.9vw,100px)",
        left: "clamp(16px,4.3vw,83px)",
        animation: phase === "entering" ? "pnCardEnter 1.2s cubic-bezier(0.22,1,0.36,1) both" : undefined,
      }}
    >
      <CardContent firstName={animFirstName} lastName={animLastName} number={displayNumber} teamLogo={teamLogo} />

      <style
        dangerouslySetInnerHTML={{
          __html:
            "@keyframes pnCardEnter{0%{opacity:0;transform:translateX(-40px) scale(0.95)}100%{opacity:1;transform:translateX(0) scale(1)}}" +
            "@keyframes pnCardLeave{0%{opacity:1;transform:translateX(0) scale(1)}100%{opacity:0;transform:translateX(-40px) scale(0.95)}}",
        }}
      />
    </div>
  );
}

function CardContent({
  firstName,
  lastName,
  number,
  teamLogo,
}: {
  firstName: string;
  lastName: string;
  number: string;
  teamLogo: string;
}) {
  return (
    <div className="flex items-center overflow-hidden" style={{ background: "#0B2E9E", paddingLeft: 10, gap: 15, height: "clamp(64px,8.3vw,90px)", width: "clamp(280px,28vw,325px)" }}>
      {/* Text area */}
      <div className="flex flex-col justify-center" style={{ gap: 5, paddingTop: 10, paddingBottom: 10, flex: 1, minWidth: 0 }}>
        {/* First name + Number row */}
        <div className="flex justify-between items-center w-full">
          <span
            className="leading-none uppercase"
            style={{ fontSize: "clamp(10px,1.3vw,14px)", color: "#F4D161", ...heavyFont }}
          >
            {firstName}
          </span>
          <span
            className="leading-none ml-auto"
            style={{ fontSize: "clamp(10px,1.3vw,14px)", color: "#F4D161", ...boldFont }}
          >
            {number}
          </span>
        </div>
        {/* Last name */}
        <span
          className="leading-none uppercase tracking-tight"
          style={{ fontSize: "clamp(34px,4.4vw,48px)", color: "#fff", ...condensedFont }}
        >
          {lastName}
        </span>
      </div>

      {/* Logo box */}
      <div
        className="flex items-center justify-center shrink-0 overflow-hidden"
        style={{ background: "#fff", width: "clamp(64px,8.3vw,90px)", height: "clamp(64px,8.3vw,90px)" }}
      >
        {teamLogo ? (
          <img
            src={teamLogo}
            alt="Team logo"
            className="object-contain"
            style={{ width: "clamp(50px,6.5vw,70px)", height: "clamp(50px,6.5vw,70px)" }}
          />
        ) : (
          <div
            className="flex items-center justify-center"
            style={{ width: "clamp(50px,6.5vw,70px)", height: "clamp(50px,6.5vw,70px)" }}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="#ccc" strokeWidth="1.5" className="w-full h-full">
              <path d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
          </div>
        )}
      </div>
    </div>
  );
}
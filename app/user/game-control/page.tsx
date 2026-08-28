"use client";

import { useEffect, useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";

interface FT {
  active: boolean; side: string; total: number; taken: number; results: boolean[]; made: number;
}

interface Player {
  name: string; number: string; score: number; fouls: number; timeouts: number; color: string;
}

interface Countdown {
  active: boolean; seconds: number;
}

interface Game {
  status: string; quarter: number; clockFormatted: string; quarterDuration: number;
  player1: Player; player2: Player; freeThrow: FT; countdown: Countdown;
}

function bgStyle(color: string) {
  return { backgroundColor: color, color: "#fff" } as React.CSSProperties;
}

export default function GameControl() {
  const [g, setG] = useState<Game | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [editP1, setEditP1] = useState("");
  const [editP2, setEditP2] = useState("");
  const [editN1, setEditN1] = useState("00");
  const [editN2, setEditN2] = useState("00");
  const [editC1, setEditC1] = useState("#0B2E9E");
  const [editC2, setEditC2] = useState("#000000");
  const [editDur, setEditDur] = useState(12);
  const [ftSide, setFtSide] = useState<"player1" | "player2" | null>(null);
  const [customCd, setCustomCd] = useState(10);

  const fetchG = useCallback(async () => {
    try {
      const r = await fetch("/user/api/game");
      if (!r.ok) return;
      setG(await r.json());
    } catch (e) { console.error("fetchG", e); }
  }, []);

  useEffect(() => { fetchG(); const id = setInterval(fetchG, 500); return () => clearInterval(id); }, [fetchG]);

  useEffect(() => {
    if (g && !editP1) {
      setEditP1(g.player1.name);
      setEditP2(g.player2.name);
      setEditN1(g.player1.number);
      setEditN2(g.player2.number);
      setEditC1(g.player1.color);
      setEditC2(g.player2.color);
      setEditDur(g.quarterDuration);
    }
  }, [g, editP1]);

  const api = useCallback(async (url: string, body?: unknown) => {
    try {
      const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
      if (!r.ok) console.error("POST fail", url, r.status);
    } catch (e) { console.error("POST error", url, e); }
    fetchG();
  }, [fetchG]);

  if (!g) return <div className="flex items-center justify-center min-h-screen text-muted-foreground">Loading...</div>;

  const ft = g.freeThrow;
  const isCountdown = g.status === "countdown";

  return (
    <div className="min-h-screen bg-background p-3 max-w-lg mx-auto space-y-3 select-none touch-action-manipulation">
      <div className="text-center">
        {isCountdown ? (
          <div className="text-5xl font-bold tabular-nums tracking-tight text-amber-500">{g.countdown.seconds}</div>
        ) : (
          <div className="text-5xl font-bold tabular-nums tracking-tight">{g.clockFormatted}</div>
        )}
        <div className="text-xs text-muted-foreground">
          {isCountdown ? "COUNTDOWN" : `Q${g.quarter} · ${g.status.toUpperCase()} · ${g.quarterDuration}min`}
        </div>
      </div>

      <div className="flex gap-2">
        <Card className="flex-1 text-center border" style={{ backgroundColor: g.player1.color + "15", borderColor: g.player1.color + "30" }}>
          <CardContent className="py-2 px-2">
            <div className="text-[10px] text-muted-foreground truncate">#{g.player1.number} {g.player1.name}</div>
            <div className="text-4xl font-extrabold">{g.player1.score}</div>
            <div className="text-[10px] text-muted-foreground">FOULS {g.player1.fouls} &middot; TO {g.player1.timeouts}</div>
          </CardContent>
        </Card>
        <Card className="flex-1 text-center border" style={{ backgroundColor: g.player2.color + "15", borderColor: g.player2.color + "30" }}>
          <CardContent className="py-2 px-2">
            <div className="text-[10px] text-muted-foreground truncate">#{g.player2.number} {g.player2.name}</div>
            <div className="text-4xl font-extrabold">{g.player2.score}</div>
            <div className="text-[10px] text-muted-foreground">FOULS {g.player2.fouls} &middot; TO {g.player2.timeouts}</div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-4 gap-2">
        <Button onClick={() => api("/user/api/game/start")} variant="default" className="min-h-[48px] text-base">START</Button>
        <Button onClick={() => api("/user/api/game/pause")} variant="secondary" className="min-h-[48px] text-base">PAUSE</Button>
        <Button onClick={() => api("/user/api/game/reset")} variant="destructive" className="min-h-[48px] text-base">RESET</Button>
        <Button onClick={() => setShowSettings(!showSettings)} variant={showSettings ? "default" : "outline"} className="min-h-[48px] text-xs">
          {showSettings ? "CLOSE" : "SET"}
        </Button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {isCountdown ? (
          <Button onClick={() => api("/user/api/game/countdown/cancel")} variant="destructive" size="sm" className="flex-1 min-h-[44px] text-xs">
            CANCEL CDOWN
          </Button>
        ) : (
          <>
            <Button onClick={() => api("/user/api/game/countdown/start", { seconds: 5 })} variant="outline" size="sm" className="min-h-[44px] text-xs flex-1 basis-[18%]">5s</Button>
            <Button onClick={() => api("/user/api/game/countdown/start", { seconds: 10 })} variant="outline" size="sm" className="min-h-[44px] text-xs flex-1 basis-[18%]">10s</Button>
            <Button onClick={() => api("/user/api/game/countdown/start", { seconds: 30 })} variant="outline" size="sm" className="min-h-[44px] text-xs flex-1 basis-[18%]">30s</Button>
            <Button onClick={() => api("/user/api/game/countdown/start", { seconds: 60 })} variant="outline" size="sm" className="min-h-[44px] text-xs flex-1 basis-[18%]">60s</Button>
            <Input type="number" value={customCd} onChange={(e) => setCustomCd(Math.max(1, parseInt(e.target.value) || 1))} min={1} max={99} className="min-h-[44px] text-xs text-center w-14" />
            <Button onClick={() => api("/user/api/game/countdown/start", { seconds: customCd })} variant="outline" size="sm" className="min-h-[44px] text-xs px-3">GO</Button>
          </>
        )}
      </div>

      {showSettings && (
        <Card>
          <CardContent className="py-3 space-y-3">
            <div className="font-medium text-sm">Settings</div>
            <div className="flex gap-2 items-center">
              <Input value={editP1} onChange={(e) => setEditP1(e.target.value.toUpperCase().slice(0, 20))} placeholder="Player 1 name" maxLength={20} className="flex-1 min-h-[44px]" />
              <Input value={editN1} onChange={(e) => setEditN1(e.target.value.slice(0, 4))} placeholder="#" maxLength={4} className="w-14 min-h-[44px] text-center" />
              <input type="color" value={editC1} onChange={(e) => setEditC1(e.target.value)} className="w-10 h-10 rounded-lg border border-input cursor-pointer p-0.5 shrink-0" />
            </div>
            <div className="flex gap-2 items-center">
              <Input value={editP2} onChange={(e) => setEditP2(e.target.value.toUpperCase().slice(0, 20))} placeholder="Player 2 name" maxLength={20} className="flex-1 min-h-[44px]" />
              <Input value={editN2} onChange={(e) => setEditN2(e.target.value.slice(0, 4))} placeholder="#" maxLength={4} className="w-14 min-h-[44px] text-center" />
              <input type="color" value={editC2} onChange={(e) => setEditC2(e.target.value)} className="w-10 h-10 rounded-lg border border-input cursor-pointer p-0.5 shrink-0" />
            </div>
            <div className="flex gap-2 items-center">
              <span className="text-xs text-muted-foreground whitespace-nowrap">Quarter min:</span>
              <Input type="number" value={editDur} onChange={(e) => setEditDur(Math.max(1, parseInt(e.target.value) || 1))} min={1} max={99} className="w-20 min-h-[44px]" />
              <Button onClick={() => { api("/user/api/game/settings", { player1Name: editP1, player2Name: editP2, player1Number: editN1, player2Number: editN2, player1Color: editC1, player2Color: editC2, quarterDuration: editDur }); setShowSettings(false); }} size="sm" className="min-h-[44px]">Apply</Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Dialog open={ftSide !== null} onOpenChange={(open) => { if (!open) setFtSide(null); }}>
        <DialogContent className="max-w-xs" showCloseButton={false}>
          <DialogTitle>Free throws</DialogTitle>
          <DialogDescription>
            {ftSide === "player1" ? g.player1.name : ftSide === "player2" ? g.player2.name : ""}
          </DialogDescription>
          <div className="flex gap-2 justify-center py-2">
            <Button onClick={() => { api("/user/api/freethrow/start", { side: ftSide, count: 1 }); setFtSide(null); }} variant="default" className="min-h-[52px] min-w-[64px] text-lg">1</Button>
            <Button onClick={() => { api("/user/api/freethrow/start", { side: ftSide, count: 2 }); setFtSide(null); }} variant="default" className="min-h-[52px] min-w-[64px] text-lg">2</Button>
            <Button onClick={() => { api("/user/api/freethrow/start", { side: ftSide, count: 3 }); setFtSide(null); }} variant="default" className="min-h-[52px] min-w-[64px] text-lg">3</Button>
          </div>
          <div className="flex justify-center">
            <Button onClick={() => setFtSide(null)} variant="outline" size="sm">Cancel</Button>
          </div>
        </DialogContent>
      </Dialog>

      {ft.active ? (
        <Card>
          <CardContent className="py-3 space-y-2">
            <div className="text-sm font-medium text-center">
              FT &middot; {ft.side === "player1" ? g.player1.name : g.player2.name} ({ft.made}/{ft.taken}/{ft.total})
            </div>
            <div className="flex gap-2 justify-center">
              <Button onClick={() => api("/user/api/freethrow/shot", { made: true })} disabled={ft.taken >= ft.total} variant="default" className="flex-1 min-h-[48px]">MADE</Button>
              <Button onClick={() => api("/user/api/freethrow/shot", { made: false })} disabled={ft.taken >= ft.total} variant="destructive" className="flex-1 min-h-[48px]">MISS</Button>
              <Button onClick={() => api("/user/api/freethrow/cancel")} variant="outline" className="flex-1 min-h-[48px]">CANCEL</Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="flex gap-2">
          <Button onClick={() => setFtSide("player1")} variant="outline" className="flex-1 min-h-[48px]" style={{ borderColor: g.player1.color + "40", color: g.player1.color }}>
            FT &middot; {g.player1.name}
          </Button>
          <Button onClick={() => setFtSide("player2")} variant="outline" className="flex-1 min-h-[48px]" style={{ borderColor: g.player2.color + "40", color: g.player2.color }}>
            FT &middot; {g.player2.name}
          </Button>
        </div>
      )}

      <div className="flex gap-2">
        <div className="flex-1 space-y-1.5">
          <div className="text-[10px] text-muted-foreground text-center truncate">{g.player1.name}</div>
          <Button onClick={() => api("/user/api/score/player1", { points: 1 })} className="w-full min-h-[48px] text-base" style={bgStyle(g.player1.color)}>+1</Button>
          <Button onClick={() => api("/user/api/score/player1", { points: 2 })} className="w-full min-h-[48px] text-base" style={bgStyle(g.player1.color)}>+2</Button>
          <Button onClick={() => api("/user/api/score/player1", { points: 3 })} className="w-full min-h-[48px] text-base" style={bgStyle(g.player1.color)}>+3</Button>
          <Button onClick={() => api("/user/api/foul/player1")} variant="outline" className="w-full min-h-[48px]">FOUL</Button>
          <Button onClick={() => api("/user/api/timeout/player1")} variant="outline" className="w-full min-h-[48px]">TIMEOUT</Button>
          <Button onClick={() => api("/user/api/score/player1/undo", { points: 2 })} variant="outline" className="w-full min-h-[48px]">UNDO 2</Button>
        </div>
        <div className="flex-1 space-y-1.5">
          <div className="text-[10px] text-muted-foreground text-center truncate">{g.player2.name}</div>
          <Button onClick={() => api("/user/api/score/player2", { points: 1 })} className="w-full min-h-[48px] text-base" style={bgStyle(g.player2.color)}>+1</Button>
          <Button onClick={() => api("/user/api/score/player2", { points: 2 })} className="w-full min-h-[48px] text-base" style={bgStyle(g.player2.color)}>+2</Button>
          <Button onClick={() => api("/user/api/score/player2", { points: 3 })} className="w-full min-h-[48px] text-base" style={bgStyle(g.player2.color)}>+3</Button>
          <Button onClick={() => api("/user/api/foul/player2")} variant="outline" className="w-full min-h-[48px]">FOUL</Button>
          <Button onClick={() => api("/user/api/timeout/player2")} variant="outline" className="w-full min-h-[48px]">TIMEOUT</Button>
          <Button onClick={() => api("/user/api/score/player2/undo", { points: 2 })} variant="outline" className="w-full min-h-[48px]">UNDO 2</Button>
        </div>
      </div>

      <div className="flex gap-1.5 justify-center flex-wrap">
        <Button onClick={() => api("/user/api/game/next-quarter")} variant="outline" size="sm" className="min-h-[44px] text-xs">NEXT Q</Button>
        <Button onClick={() => api("/user/api/quarter/set", { quarter: 1 })} variant="outline" size="sm" className="min-h-[44px] text-xs">Q1</Button>
        <Button onClick={() => api("/user/api/quarter/set", { quarter: 2 })} variant="outline" size="sm" className="min-h-[44px] text-xs">Q2</Button>
        <Button onClick={() => api("/user/api/quarter/set", { quarter: 3 })} variant="outline" size="sm" className="min-h-[44px] text-xs">Q3</Button>
        <Button onClick={() => api("/user/api/quarter/set", { quarter: 4 })} variant="outline" size="sm" className="min-h-[44px] text-xs">Q4</Button>
      </div>
    </div>
  );
}

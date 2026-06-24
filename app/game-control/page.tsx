"use client";

import { useEffect, useState, useCallback } from "react";

interface FT {
  active: boolean; side: string; total: number; taken: number; results: boolean[]; made: number;
}

interface Game {
  status: string; quarter: number; clockFormatted: string;
  player1: { name: string; score: number; fouls: number; timeouts: number };
  player2: { name: string; score: number; fouls: number; timeouts: number };
  freeThrow: FT;
}

function btn(s: React.CSSProperties = {}): React.CSSProperties {
  return {
    padding: "12px 16px", fontSize: 16, fontWeight: 600, border: "none", borderRadius: 10,
    cursor: "pointer", touchAction: "manipulation", WebkitTapHighlightColor: "transparent",
    ...s,
  };
}

export default function GameControl() {
  const [g, setG] = useState<Game | null>(null);

  const fetchG = useCallback(async () => {
    try {
      const r = await fetch("/api/game");
      if (!r.ok) return;
      setG(await r.json());
    } catch {}
  }, []);

  useEffect(() => { fetchG(); const id = setInterval(fetchG, 500); return () => clearInterval(id); }, [fetchG]);

  const api = async (url: string, body?: unknown) => {
    try {
      const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
      if (r.ok) setG((await r.json()).game);
    } catch {}
  };

  if (!g) return <div style={{ padding: 20, color: "#fff", background: "#111", minHeight: "100vh" }}>Loading...</div>;

  const ft = g.freeThrow;

  return (
    <div style={{ padding: "12px", background: "#0f0f0f", minHeight: "100vh", color: "#fff", fontFamily: "system-ui, sans-serif", maxWidth: 500, margin: "0 auto", userSelect: "none", lineHeight: 1.2 }}>
      <div style={{ textAlign: "center", marginBottom: 12 }}>
        <div style={{ fontSize: 28, fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>{g.clockFormatted}</div>
        <div style={{ fontSize: 12, color: "#888" }}>Q{g.quarter} &middot; {g.status.toUpperCase()}</div>
      </div>

      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <div style={{ flex: 1, background: "#1a1a2e", borderRadius: 12, padding: 12, textAlign: "center" }}>
          <div style={{ fontSize: 11, color: "#888", marginBottom: 2 }}>{g.player1.name}</div>
          <div style={{ fontSize: 40, fontWeight: 800 }}>{g.player1.score}</div>
          <div style={{ fontSize: 11, color: "#666" }}>FOULS {g.player1.fouls} &middot; TO {g.player1.timeouts}</div>
        </div>
        <div style={{ flex: 1, background: "#1e1e1e", borderRadius: 12, padding: 12, textAlign: "center" }}>
          <div style={{ fontSize: 11, color: "#888", marginBottom: 2 }}>{g.player2.name}</div>
          <div style={{ fontSize: 40, fontWeight: 800 }}>{g.player2.score}</div>
          <div style={{ fontSize: 11, color: "#666" }}>FOULS {g.player2.fouls} &middot; TO {g.player2.timeouts}</div>
        </div>
      </div>

      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <button onClick={() => api("/api/game/start")} style={btn({ flex: 1, background: "#22C55E", color: "#000" })}>START</button>
        <button onClick={() => api("/api/game/pause")} style={btn({ flex: 1, background: "#F4D161", color: "#000" })}>PAUSE</button>
        <button onClick={() => api("/api/game/reset")} style={btn({ flex: 1, background: "#EF4444", color: "#fff" })}>RESET</button>
      </div>

      {ft.active ? (
        <div style={{ background: "#1a1a2e", borderRadius: 12, padding: 12, marginBottom: 12 }}>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8, textAlign: "center" }}>
            FREETHROW &middot; {ft.side === "player1" ? g.player1.name : g.player2.name} ({ft.made}/{ft.taken}/{ft.total})
          </div>
          <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
            <button onClick={() => api("/api/freethrow/shot", { made: true })} disabled={ft.taken >= ft.total} style={btn({ background: ft.taken >= ft.total ? "#333" : "#F4D161", color: "#000", opacity: ft.taken >= ft.total ? 0.5 : 1 })}>
              MADE
            </button>
            <button onClick={() => api("/api/freethrow/shot", { made: false })} disabled={ft.taken >= ft.total} style={btn({ background: ft.taken >= ft.total ? "#333" : "#EF4444", color: "#fff", opacity: ft.taken >= ft.total ? 0.5 : 1 })}>
              MISS
            </button>
            <button onClick={() => api("/api/freethrow/cancel")} style={btn({ background: "#666", color: "#fff" })}>
              CANCEL
            </button>
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
          <button onClick={() => api("/api/freethrow/start", { side: "player1", count: 2 })} style={btn({ flex: 1, background: "#1a1a2e", color: "#fff", fontSize: 13 })}>
            1v1 FT<br />P1
          </button>
          <button onClick={() => api("/api/freethrow/start", { side: "player2", count: 2 })} style={btn({ flex: 1, background: "#1e1e1e", color: "#fff", fontSize: 13 })}>
            1v1 FT<br />P2
          </button>
          <button onClick={() => api("/api/freethrow/start", { side: "player1", count: 3 })} style={btn({ flex: 1, background: "#1a1a2e", color: "#fff", fontSize: 13 })}>
            3 FT<br />P1
          </button>
          <button onClick={() => api("/api/freethrow/start", { side: "player2", count: 3 })} style={btn({ flex: 1, background: "#1e1e1e", color: "#fff", fontSize: 13 })}>
            3 FT<br />P2
          </button>
        </div>
      )}

      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ fontSize: 11, color: "#888", textAlign: "center" }}>{g.player1.name}</div>
          <button onClick={() => api("/api/score/player1", { points: 1 })} style={btn({ background: "#1a1a2e", color: "#fff" })}>+1</button>
          <button onClick={() => api("/api/score/player1", { points: 2 })} style={btn({ background: "#1a1a2e", color: "#fff" })}>+2</button>
          <button onClick={() => api("/api/score/player1", { points: 3 })} style={btn({ background: "#1a1a2e", color: "#fff" })}>+3</button>
          <button onClick={() => api("/api/foul/player1")} style={btn({ background: "#F4D16120", color: "#F4D161", fontSize: 13 })}>FOUL</button>
          <button onClick={() => api("/api/timeout/player1")} style={btn({ background: "#517AFF20", color: "#517AFF", fontSize: 13 })}>TIMEOUT</button>
          <button onClick={() => api("/api/score/player1/undo", { points: 2 })} style={btn({ background: "#EF444420", color: "#EF4444", fontSize: 13 })}>UNDO 2</button>
        </div>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ fontSize: 11, color: "#888", textAlign: "center" }}>{g.player2.name}</div>
          <button onClick={() => api("/api/score/player2", { points: 1 })} style={btn({ background: "#1e1e1e", color: "#fff" })}>+1</button>
          <button onClick={() => api("/api/score/player2", { points: 2 })} style={btn({ background: "#1e1e1e", color: "#fff" })}>+2</button>
          <button onClick={() => api("/api/score/player2", { points: 3 })} style={btn({ background: "#1e1e1e", color: "#fff" })}>+3</button>
          <button onClick={() => api("/api/foul/player2")} style={btn({ background: "#F4D16120", color: "#F4D161", fontSize: 13 })}>FOUL</button>
          <button onClick={() => api("/api/timeout/player2")} style={btn({ background: "#517AFF20", color: "#517AFF", fontSize: 13 })}>TIMEOUT</button>
          <button onClick={() => api("/api/score/player2/undo", { points: 2 })} style={btn({ background: "#EF444420", color: "#EF4444", fontSize: 13 })}>UNDO 2</button>
        </div>
      </div>

      <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
        <button onClick={() => api("/api/game/next-quarter")} style={btn({ background: "#333", color: "#fff", fontSize: 13 })}>NEXT Q</button>
        <button onClick={() => api("/api/quarter/set", { quarter: 1 })} style={btn({ background: "#333", color: "#fff", fontSize: 13 })}>Q1</button>
        <button onClick={() => api("/api/quarter/set", { quarter: 2 })} style={btn({ background: "#333", color: "#fff", fontSize: 13 })}>Q2</button>
        <button onClick={() => api("/api/quarter/set", { quarter: 3 })} style={btn({ background: "#333", color: "#fff", fontSize: 13 })}>Q3</button>
        <button onClick={() => api("/api/quarter/set", { quarter: 4 })} style={btn({ background: "#333", color: "#fff", fontSize: 13 })}>Q4</button>
      </div>
    </div>
  );
}

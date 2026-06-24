export interface Clock {
  minutes: number;
  seconds: number;
  tenths: number;
}

export interface Player {
  name: string;
  score: number;
  fouls: number;
  timeouts: number;
}

export interface FreeThrow {
  active: boolean;
  playerId: number | null;
  playerName: string;
  side: string;
  total: number;
  taken: number;
  results: boolean[];
  made: number;
}

export interface GameState {
  status: "stopped" | "running" | "paused";
  player1: Player;
  player2: Player;
  clock: Clock;
  quarter: number;
  totalQuarters: number;
  quarterDuration: number;
  freeThrow: FreeThrow;
  lastReset: string | null;
  clockInterval: boolean;
}

function defaultPlayer(name: string): Player {
  return { name, score: 0, fouls: 0, timeouts: 3 };
}

function defaultState(): GameState {
  return {
    status: "stopped",
    player1: defaultPlayer("PLAYER 1"),
    player2: defaultPlayer("PLAYER 2"),
    clock: { minutes: 12, seconds: 0, tenths: 0 },
    quarter: 1,
    totalQuarters: 4,
    quarterDuration: 12,
    freeThrow: {
      active: false,
      playerId: null,
      playerName: "",
      side: "",
      total: 0,
      taken: 0,
      results: [],
      made: 0,
    },
    lastReset: null,
    clockInterval: false,
  };
}

let state: GameState = defaultState();
let tickInterval: ReturnType<typeof setInterval> | null = null;

function tick() {
  if (state.status !== "running" || state.freeThrow.active) return;
  state.clock.tenths -= 1;
  if (state.clock.tenths < 0) {
    state.clock.tenths = 9;
    state.clock.seconds -= 1;
    if (state.clock.seconds < 0) {
      state.clock.seconds = 59;
      state.clock.minutes -= 1;
      if (state.clock.minutes < 0) {
        state.clock.minutes = 0;
        state.clock.seconds = 0;
        state.clock.tenths = 0;
        state.status = "stopped";
        stopTick();
      }
    }
  }
}

function startTick() {
  if (tickInterval) return;
  tickInterval = setInterval(tick, 100);
}

function stopTick() {
  if (tickInterval) {
    clearInterval(tickInterval);
    tickInterval = null;
  }
}

function formatClock(c: Clock): string {
  const min = String(c.minutes).padStart(2, "0");
  const sec = String(c.seconds).padStart(2, "0");
  const tenths = c.tenths;
  return `${min}:${sec}.${tenths}`;
}

export function getGame(): GameState & { clockFormatted: string; clockInterval: boolean } {
  return {
    ...state,
    clockFormatted: formatClock(state.clock),
    clockInterval: state.clockInterval,
  };
}

export function startGame(): GameState {
  if (state.freeThrow.active) return state;
  state.status = "running";
  state.clockInterval = false;
  startTick();
  return getGame();
}

export function pauseGame(): GameState {
  state.status = "paused";
  stopTick();
  return getGame();
}

export function resetGame(): GameState {
  stopTick();
  state = defaultState();
  return getGame();
}

export function addScore(side: "player1" | "player2", points: number): GameState {
  const p = state[side];
  p.score = Math.max(0, p.score + points);
  return getGame();
}

export function undoScore(side: "player1" | "player2", points: number): GameState {
  const p = state[side];
  p.score = Math.max(0, p.score - points);
  return getGame();
}

export function addFoul(side: "player1" | "player2"): GameState {
  state[side].fouls += 1;
  return getGame();
}

export function useTimeout(side: "player1" | "player2"): GameState {
  if (state[side].timeouts <= 0) return getGame();
  state[side].timeouts -= 1;
  state.status = "paused";
  stopTick();
  return getGame();
}

export function setClock(minutes?: number, seconds?: number, tenths?: number): GameState {
  if (minutes !== undefined) state.clock.minutes = minutes;
  if (seconds !== undefined) state.clock.seconds = seconds;
  if (tenths !== undefined) state.clock.tenths = tenths;
  return getGame();
}

export function setQuarter(q: number): GameState {
  state.quarter = Math.max(1, Math.min(state.totalQuarters, q));
  return getGame();
}

export function nextQuarter(): GameState {
  if (state.quarter < state.totalQuarters) {
    state.quarter += 1;
    state.clock.minutes = state.quarterDuration;
    state.clock.seconds = 0;
    state.clock.tenths = 0;
    state.clockInterval = true;
    state.status = "stopped";
    stopTick();
  }
  return getGame();
}

export function setQuarterDuration(minutes: number): GameState {
  state.quarterDuration = minutes;
  state.clock.minutes = minutes;
  state.clock.seconds = 0;
  state.clock.tenths = 0;
  stopTick();
  state.status = "stopped";
  return getGame();
}

export function startFreeThrow(side: "player1" | "player2", count: number): GameState {
  const n = Math.max(1, Math.min(3, count));
  const p = state[side];
  const playerIndex = side === "player1" ? 1 : 2;
  state.freeThrow = {
    active: true,
    playerId: playerIndex,
    playerName: p.name,
    side,
    total: n,
    taken: 0,
    results: [],
    made: 0,
  };
  state.status = "paused";
  stopTick();
  return getGame();
}

export function recordFreeThrow(made: boolean): GameState {
  if (!state.freeThrow.active) return getGame();
  const ft = state.freeThrow;
  if (ft.taken >= ft.total) return getGame();
  ft.results.push(made);
  ft.taken += 1;
  if (made) ft.made += 1;
  if (ft.taken >= ft.total) {
    ft.active = false;
  }
  return getGame();
}

export function cancelFreeThrow(): GameState {
  state.freeThrow = {
    active: false,
    playerId: null,
    playerName: "",
    side: "",
    total: 0,
    taken: 0,
    results: [],
    made: 0,
  };
  return getGame();
}

export function setPlayerName(player1?: string, player2?: string): GameState {
  if (player1 !== undefined) state.player1.name = player1.toUpperCase().slice(0, 10);
  if (player2 !== undefined) state.player2.name = player2.toUpperCase().slice(0, 10);
  return getGame();
}

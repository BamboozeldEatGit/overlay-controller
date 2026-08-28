import { existsSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";

const STATE_PATH = join(process.cwd(), "user", ".game-state.json");

export interface Clock {
  minutes: number;
  seconds: number;
  tenths: number;
}

export interface Player {
  name: string;
  number: string;
  score: number;
  fouls: number;
  timeouts: number;
  color: string;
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

export interface Countdown {
  active: boolean;
  seconds: number;
}

export interface GameState {
  status: "stopped" | "running" | "paused" | "countdown";
  player1: Player;
  player2: Player;
  clock: Clock;
  quarter: number;
  totalQuarters: number;
  quarterDuration: number;
  freeThrow: FreeThrow;
  countdown: Countdown;
  lastReset: string | null;
  clockTicking: boolean;
}

function defaultPlayer(name: string): Player {
  return { name, number: "00", score: 0, fouls: 0, timeouts: 3, color: "#0B2E9E" };
}

function defaultState(): GameState {
  return {
    status: "stopped",
    player1: defaultPlayer("PLAYER 1"),
    player2: { ...defaultPlayer("PLAYER 2"), color: "#000000" },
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
    countdown: { active: false, seconds: 0 },
    lastReset: null,
    clockTicking: false,
  };
}

function loadState(): GameState {
  try {
    if (existsSync(STATE_PATH)) {
      const raw = readFileSync(STATE_PATH, "utf-8");
      const parsed = JSON.parse(raw) as GameState;
      return { ...defaultState(), ...parsed, countdown: parsed.countdown ?? defaultState().countdown };
    }
  } catch {}
  return defaultState();
}

function saveState(s: GameState): void {
  try {
    writeFileSync(STATE_PATH, JSON.stringify(s), "utf-8");
  } catch {}
}

// In-memory cache for fast reads; mutations work on in-memory state
let state: GameState = loadState();
let tickInterval: ReturnType<typeof setInterval> | null = null;
let countdownInterval: ReturnType<typeof setInterval> | null = null;
let tickCounter = 0;

// 5-second delayed state for overlays. Snapshots are taken on every mutation
// and periodically during ticks, then released via setTimeout.
let delayedState: (GameState & { _snapId: number }) | null = null;
let delayedStateTime = 0;
let snapIdCounter = 0;

function scheduleDelayedState() {
  const id = ++snapIdCounter;
  const snapshot = JSON.parse(JSON.stringify(state)) as GameState & { _snapId: number };
  snapshot._snapId = id;
  setTimeout(() => {
    // Only apply if no newer snapshot has already been applied
    if (!delayedState || id > delayedState._snapId) {
      delayedState = snapshot;
      delayedStateTime = Date.now();
    }
  }, 5000);
}

if (state.clockTicking && state.status === "running" && !state.freeThrow.active) {
  tickInterval = setInterval(tick, 100);
}

if (state.countdown.active && state.status === "countdown") {
  countdownInterval = setInterval(countdownTick, 1000);
}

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
        saveState(state);
        return;
      }
    }
  }
  tickCounter++;
  if (tickCounter % 10 === 0) {
    saveState(state);
    scheduleDelayedState();
  }
}

function countdownTick() {
  state.countdown.seconds -= 1;
  if (state.countdown.seconds <= 0) {
    state.countdown.seconds = 0;
    state.countdown.active = false;
    stopCountdownTick();
    state.status = "running";
    startTick();
  }
  saveState(state);
  scheduleDelayedState();
}

function startCountdownTick() {
  if (countdownInterval) return;
  countdownInterval = setInterval(countdownTick, 1000);
}

function stopCountdownTick() {
  if (countdownInterval) {
    clearInterval(countdownInterval);
    countdownInterval = null;
  }
}

function startTick() {
  if (tickInterval) return;
  state.clockTicking = true;
  tickInterval = setInterval(tick, 100);
}

function stopTick() {
  if (tickInterval) {
    clearInterval(tickInterval);
    tickInterval = null;
  }
  state.clockTicking = false;
}

function formatClock(c: Clock): string {
  const min = String(c.minutes).padStart(2, "0");
  const sec = String(c.seconds).padStart(2, "0");
  const tenths = c.tenths;
  return `${min}:${sec}.${tenths}`;
}

function reload() {
  state = loadState();
}

function persistAndReturn(): GameState & { clockFormatted: string; clockInterval: boolean } {
  saveState(state);
  scheduleDelayedState();
  return {
    ...state,
    clockFormatted: formatClock(state.clock),
    clockInterval: state.clockTicking,
  };
}

export function getGame(): GameState & { clockFormatted: string; clockInterval: boolean } {
  return {
    ...state,
    clockFormatted: formatClock(state.clock),
    clockInterval: state.clockTicking,
  };
}

export function getDelayedGame(): GameState & { clockFormatted: string; clockInterval: boolean } {
  if (!delayedState) return getGame();
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { _snapId, ...clean } = delayedState;
  const result = JSON.parse(JSON.stringify(clean)) as GameState;
  // Advance the clock for time elapsed since the snapshot was released
  if (result.status === "running" && !result.freeThrow.active) {
    const sinceRelease = Date.now() - delayedStateTime;
    let n = Math.floor(sinceRelease / 100);
    while (n-- > 0) {
      result.clock.tenths -= 1;
      if (result.clock.tenths >= 0) continue;
      result.clock.tenths = 9;
      result.clock.seconds -= 1;
      if (result.clock.seconds >= 0) continue;
      result.clock.seconds = 59;
      result.clock.minutes -= 1;
      if (result.clock.minutes >= 0) continue;
      result.clock.minutes = 0; result.clock.seconds = 0; result.clock.tenths = 0;
      result.status = "stopped";
      break;
    }
  }
  return {
    ...result,
    clockFormatted: formatClock(result.clock),
    clockInterval: result.clockTicking,
  };
}

export function startGame() {
  if (state.freeThrow.active) return getGame();
  if (state.status === "countdown") {
    stopCountdownTick();
    state.countdown.active = false;
    state.countdown.seconds = 0;
  }
  state.status = "running";
  startTick();
  return persistAndReturn();
}

export function pauseGame() {
  state.status = "paused";
  stopTick();
  return persistAndReturn();
}

export function resetGame() {
  stopTick();
  stopCountdownTick();
  state = defaultState();
  return persistAndReturn();
}

export function addScore(side: "player1" | "player2", points: number) {
  state[side].score = Math.max(0, state[side].score + points);
  return persistAndReturn();
}

export function undoScore(side: "player1" | "player2", points: number) {
  state[side].score = Math.max(0, state[side].score - points);
  return persistAndReturn();
}

export function addFoul(side: "player1" | "player2") {
  state[side].fouls += 1;
  return persistAndReturn();
}

export function useTimeout(side: "player1" | "player2") {
  if (state[side].timeouts <= 0) return getGame();
  state[side].timeouts -= 1;
  state.status = "paused";
  stopTick();
  return persistAndReturn();
}

export function startCountdown(seconds: number) {
  if (state.status === "countdown" || state.status === "running") return getGame();
  stopTick();
  state.status = "countdown";
  state.countdown.active = true;
  state.countdown.seconds = Math.max(1, Math.min(99, Math.floor(seconds)));
  startCountdownTick();
  return persistAndReturn();
}

export function cancelCountdown() {
  if (state.status !== "countdown") return getGame();
  stopCountdownTick();
  state.countdown.active = false;
  state.countdown.seconds = 0;
  state.status = "stopped";
  return persistAndReturn();
}

export function setClock(minutes?: number, seconds?: number, tenths?: number) {
  if (minutes !== undefined) state.clock.minutes = minutes;
  if (seconds !== undefined) state.clock.seconds = seconds;
  if (tenths !== undefined) state.clock.tenths = tenths;
  return persistAndReturn();
}

export function setQuarter(q: number) {
  state.quarter = Math.max(1, Math.min(state.totalQuarters, q));
  return persistAndReturn();
}

export function nextQuarter() {
  if (state.quarter < state.totalQuarters) {
    state.quarter += 1;
    state.clock.minutes = state.quarterDuration;
    state.clock.seconds = 0;
    state.clock.tenths = 0;
    state.status = "stopped";
    stopTick();
  }
  return persistAndReturn();
}

export function setQuarterDuration(minutes: number) {
  state.quarterDuration = minutes;
  state.clock.minutes = minutes;
  state.clock.seconds = 0;
  state.clock.tenths = 0;
  stopTick();
  state.status = "stopped";
  return persistAndReturn();
}

export function startFreeThrow(side: "player1" | "player2", count: number) {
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
  return persistAndReturn();
}

export function recordFreeThrow(made: boolean) {
  if (!state.freeThrow.active) return getGame();
  const ft = state.freeThrow;
  if (ft.taken >= ft.total) return getGame();
  ft.results.push(made);
  ft.taken += 1;
  if (made) {
    ft.made += 1;
    state[ft.side as "player1" | "player2"].score += 1;
  }
  if (ft.taken >= ft.total) {
    ft.active = false;
    state.status = "running";
    startTick();
  }
  return persistAndReturn();
}

export function cancelFreeThrow() {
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
  return persistAndReturn();
}

export function setPlayerName(player1?: string, player2?: string) {
  if (player1 !== undefined) state.player1.name = player1.toUpperCase().slice(0, 20);
  if (player2 !== undefined) state.player2.name = player2.toUpperCase().slice(0, 20);
  return persistAndReturn();
}

export function updateSettings(opts: {
  player1Name?: string; player2Name?: string;
  player1Number?: string; player2Number?: string;
  player1Color?: string; player2Color?: string;
  quarterDuration?: number;
}) {
  if (opts.player1Name !== undefined) state.player1.name = opts.player1Name.toUpperCase().slice(0, 20);
  if (opts.player2Name !== undefined) state.player2.name = opts.player2Name.toUpperCase().slice(0, 20);
  if (opts.player1Number !== undefined) state.player1.number = opts.player1Number;
  if (opts.player2Number !== undefined) state.player2.number = opts.player2Number;
  if (opts.player1Color !== undefined) state.player1.color = opts.player1Color;
  if (opts.player2Color !== undefined) state.player2.color = opts.player2Color;
  if (opts.quarterDuration !== undefined) {
    state.quarterDuration = opts.quarterDuration;
    state.clock.minutes = opts.quarterDuration;
    state.clock.seconds = 0;
    state.clock.tenths = 0;
    stopTick();
    state.status = "stopped";
  }
  return persistAndReturn();
}

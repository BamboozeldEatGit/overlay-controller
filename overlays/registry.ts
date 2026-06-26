export type OverlayPosition =
  | "top-left" | "top-center" | "top-right"
  | "center-left" | "center" | "center-right"
  | "bottom-left" | "bottom-center" | "bottom-right";

export type AnimationPhase = "entering" | "entered" | "leaving";

export interface OverlayAnimation {
  enter?: number;
  leave?: number;
}

export type PropType = "string" | "number" | "boolean" | "color" | "select" | "button";

export interface ButtonAction {
  type: "increment" | "set" | "cycle";
  targets?: string[];
  by?: number;
  value?: any;
  steps?: Record<string, any>[];
}

export interface PropDefinition {
  key: string;
  label: string;
  type: PropType;
  default: any;
  options?: { label: string; value: any }[];
  min?: number;
  max?: number;
  step?: number;
  action?: ButtonAction;
}

export interface OverlayConfig {
  id: string;
  name: string;
  description: string;
  position: OverlayPosition;
  priority: number;
  animation?: OverlayAnimation;
  props?: PropDefinition[];
  retainPropsDuringTransition?: boolean;
  import: () => Promise<any>;
}

export const overlays: OverlayConfig[] = [
  {
    id: "LowerThird",
    name: "Lower Third",
    description: "Lower third title overlay with name and role",
    position: "bottom-left",
    priority: 10,
    animation: { enter: 1200, leave: 300 },
    props: [
      { key: "label", label: "Label", type: "string", default: "SPEAKER" },
      { key: "name", label: "Name", type: "string", default: "John Doe" },
      { key: "role", label: "Role", type: "string", default: "Software Engineer" },
    ],
    import: () => import("./LowerThird"),
  },
  {
    id: "ScoreBug",
    name: "Score Bug",
    description: "Match score overlay for live events",
    position: "top-center",
    priority: 20,
    animation: { enter: 1200, leave: 350 },
    props: [
      { key: "homeTeam", label: "Home Team", type: "string", default: "HOME" },
      { key: "awayTeam", label: "Away Team", type: "string", default: "AWAY" },
      { key: "homeScore", label: "Home Score", type: "number", default: 3, min: 0, max: 99 },
      { key: "awayScore", label: "Away Score", type: "number", default: 1, min: 0, max: 99 },
      { key: "status", label: "Status", type: "string", default: "FINAL" },
      { key: "homeScoreUp", label: "Home +1", type: "button", default: 0, action: { type: "increment", targets: ["homeScore"], by: 1 } },
      { key: "awayScoreUp", label: "Away +1", type: "button", default: 0, action: { type: "increment", targets: ["awayScore"], by: 1 } },
      { key: "scoresReset", label: "Reset", type: "button", default: 0, action: { type: "set", targets: ["homeScore", "awayScore"], value: 0 } },
    ],
    import: () => import("./ScoreBug"),
  },
  {
    id: "GameTimer",
    name: "Game Timer",
    description: "Game quarter and clock timer widget for top-left",
    position: "top-left",
    priority: 60,
    animation: { enter: 1200, leave: 350 },
    retainPropsDuringTransition: true,
    props: [
      { key: "startQuarter", label: "Quarter", type: "string", default: "Start" },
      { key: "startTime", label: "Time", type: "string", default: "9:34" },
      { key: "useApi", label: "Live API", type: "boolean", default: true },
      { key: "apiUrl", label: "API URL", type: "string", default: "/api/game" },
      { key: "showReplay", label: "Show Replay", type: "boolean", default: false },
    ],
    import: () => import("./GameTimer"),
  },
  {
    id: "ScoreBoard",
    name: "Score Board",
    description: "Scoreboard overlay with team names, scores, and game clock",
    position: "center",
    priority: 50,
    animation: { enter: 1200, leave: 350 },
    props: [
      { key: "homeTeam", label: "Home Team", type: "string", default: "NYC" },
      { key: "awayTeam", label: "Away Team", type: "string", default: "SAN" },
      { key: "homeScore", label: "Home Score", type: "number", default: 1, min: 0, max: 999 },
      { key: "awayScore", label: "Away Score", type: "number", default: 58, min: 0, max: 999 },
      { key: "homeColor", label: "Home Color", type: "color", default: "#0B2E9E" },
      { key: "awayColor", label: "Away Color", type: "color", default: "#000000" },
      { key: "quarter", label: "Quarter", type: "string", default: "Q3" },
      { key: "gameClock", label: "Game Clock", type: "string", default: "07:54" },
      { key: "useApi", label: "Live API", type: "boolean", default: true },
      { key: "apiUrl", label: "API URL", type: "string", default: "/api/game" },
      { key: "homeScoreUp", label: "Home +1", type: "button", default: 0, action: { type: "increment", targets: ["homeScore"], by: 1 } },
      { key: "awayScoreUp", label: "Away +1", type: "button", default: 0, action: { type: "increment", targets: ["awayScore"], by: 1 } },
      { key: "scoresReset", label: "Reset", type: "button", default: 0, action: { type: "set", targets: ["homeScore", "awayScore"], value: 0 } },
    ],
    import: () => import("./ScoreBoard"),
  },
  {
    id: "PlayerNameCard",
    name: "Player Name Card",
    description: "Player name card overlay with jersey number and team logo",
    position: "bottom-left",
    priority: 40,
    animation: { enter: 1200, leave: 350 },
    props: [
      { key: "player", label: "Player", type: "select", default: "player1", options: [{ label: "Player 1", value: "player1" }, { label: "Player 2", value: "player2" }] },
      { key: "useApi", label: "Live API", type: "boolean", default: true },
      { key: "firstName", label: "First Name", type: "string", default: "FIRSTNAME" },
      { key: "lastName", label: "Last Name", type: "string", default: "LASTNAME" },
      { key: "number", label: "Number", type: "string", default: "##" },
      { key: "teamLogo", label: "Team Logo URL", type: "string", default: "/1v1%20logo%203.png" },
    ],
    import: () => import("./PlayerNameCard"),
  },
  {
    id: "FullScreenTitle",
    name: "Full Screen Title",
    description: "Full screen title card with background",
    position: "center",
    priority: 100,
    animation: { enter: 1200, leave: 400 },
    props: [
      { key: "title", label: "Title", type: "string", default: "Welcome" },
      { key: "subtitle", label: "Subtitle", type: "string", default: "to the show" },
      { key: "label", label: "Label", type: "string", default: "Live Presentation" },
      { key: "bgStart", label: "Bg Start", type: "color", default: "#7c3aed" },
      { key: "bgEnd", label: "Bg End", type: "color", default: "#312e81" },
      { key: "cycleBg", label: "Cycle Bg", type: "button", default: 0, action: { type: "cycle", steps: [
        { bgStart: "#7c3aed", bgEnd: "#312e81" },
        { bgStart: "#dc2626", bgEnd: "#7f1d1d" },
        { bgStart: "#059669", bgEnd: "#064e3b" },
        { bgStart: "#2563eb", bgEnd: "#1e3a5f" },
        { bgStart: "#d97706", bgEnd: "#78350f" },
      ] } },
    ],
    import: () => import("./FullScreenTitle"),
  },
];

export const overlayMap = Object.fromEntries(
  overlays.map((o) => [o.id, o])
);

export const overlayImports: Record<string, () => Promise<any>> =
  Object.fromEntries(overlays.map((o) => [o.id, o.import]));

export const positionStyles: Record<OverlayPosition, string> = {
  "top-left": "top-0 left-0",
  "top-center": "top-0 left-1/2 -translate-x-1/2",
  "top-right": "top-0 right-0",
  "center-left": "top-1/2 -translate-y-1/2 left-0",
  "center": "top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2",
  "center-right": "top-1/2 -translate-y-1/2 right-0",
  "bottom-left": "bottom-0 left-0",
  "bottom-center": "bottom-0 left-1/2 -translate-x-1/2",
  "bottom-right": "bottom-0 right-0",
};

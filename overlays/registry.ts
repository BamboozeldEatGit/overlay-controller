export type OverlayPosition =
  | "top-left" | "top-center" | "top-right"
  | "center-left" | "center" | "center-right"
  | "bottom-left" | "bottom-center" | "bottom-right";

export type AnimationPhase = "entering" | "entered" | "leaving";

export interface OverlayAnimation {
  enter?: number;
  leave?: number;
}

export interface OverlayConfig {
  id: string;
  name: string;
  description: string;
  position: OverlayPosition;
  priority: number;
  animation?: OverlayAnimation;
  import: () => Promise<any>;
}

export const overlays: OverlayConfig[] = [
  {
    id: "LowerThird",
    name: "Lower Third",
    description: "Lower third title overlay with name and role",
    position: "bottom-left",
    priority: 10,
    animation: { enter: 400, leave: 300 },
    import: () => import("./LowerThird"),
  },
  {
    id: "ScoreBug",
    name: "Score Bug",
    description: "Match score overlay for live events",
    position: "top-center",
    priority: 20,
    animation: { enter: 500, leave: 350 },
    import: () => import("./ScoreBug"),
  },
  {
    id: "FullScreenTitle",
    name: "Full Screen Title",
    description: "Full screen title card with background",
    position: "center",
    priority: 100,
    animation: { enter: 600, leave: 400 },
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

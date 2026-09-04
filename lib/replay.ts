export interface Marker {
  time: number;
  enabled?: boolean;
  props: Record<string, any>;
}

export interface Track {
  overlayId: string;
  startTime: number;
  endTime: number;
  markers: Marker[];
}

export interface TimelineState {
  duration: number;
  fps: number;
  tracks: Track[];
}

export function buildDefaultTimeline(): TimelineState {
  return { duration: 10, fps: 30, tracks: [] };
}

export function roundToFrame(t: number, fps: number): number {
  return Math.round(t * fps) / fps;
}

/**
 * Samples the marker list at a given time using "hold" semantics:
 * the props from the last marker at or before this time apply until the
 * next marker. Before the first marker, defaults/{} apply.
 */
export function interpolateProps(
  track: Track,
  time: number
): Record<string, any> | null {
  if (time < track.startTime || time > track.endTime) return null;
  const { markers } = track;
  if (markers.length === 0) return {};

  const localTime = time - track.startTime;
  let current: Marker | null = null;
  for (const marker of markers) {
    if (marker.time <= localTime) current = marker;
    else break;
  }
  if (!current) return {};
  return { ...current.props };
}

export function isVisibleAt(track: Track, time: number): boolean {
  const props = interpolateProps(track, time);
  if (!props) return false;
  if (track.markers.length === 0) return true;
  return props.enabled !== false;
}

export interface OverlayAnimConfig {
  enter?: number;
  leave?: number;
}

export interface OverlayAnimFrame {
  rendered: boolean;
  phase: "entering" | "entered" | "leaving" | null;
  progress: number;
}

import type { CSSProperties } from "react";

/**
 * The wrapper reveal the live streamout page applies when an overlay is made
 * visible/hidden (see OverlayAnim in app/streamout/page.tsx): enter fades in
 * + unblurs over 1.2s (cubic-bezier(0.4,0,0.2,1)), leave fades out + blurs +
 * drops 30px over 0.35s ease-in. In the replay this is reproduced as a
 * paused CSS keyframe animation driven by a negative animation-delay, so the
 * rendered frame is a pure function of timeline time (identical on scrub,
 * playback, and every exported frame).
 */
const REVEAL_ENTER_DURATION = 1200; // ms (matches OverlayAnim CSS)
const REVEAL_LEAVE_DURATION = 350; // ms (matches OverlayAnim CSS)

export function overlayAnimStyle(
  frame: OverlayAnimFrame
): CSSProperties {
  if (!frame.rendered || (!frame.phase && frame.phase !== "entered")) return {};
  if (frame.phase === "entered") return {};
  if (frame.phase === "entering") {
    return {
      animationName: "ovl-reveal-enter",
      animationDuration: `${REVEAL_ENTER_DURATION}ms`,
      animationDelay: `${-frame.progress * REVEAL_ENTER_DURATION}ms`,
      animationFillMode: "both",
      animationPlayState: "paused",
      animationTimingFunction: "cubic-bezier(0.4, 0, 0.2, 1)",
    };
  }
  return {
    animationName: "ovl-reveal-leave",
    animationDuration: `${REVEAL_LEAVE_DURATION}ms`,
    animationDelay: `${-frame.progress * REVEAL_LEAVE_DURATION}ms`,
    animationFillMode: "both",
    animationPlayState: "paused",
    animationTimingFunction: "ease-in",
  };
}

/**
 * Computes the animation phase for an overlay at a timeline time:
 *  - entry window: [startTime, startTime + enter)   → "entering"
 *  - steady state: → "entered"
 *  - leave window: (endTime - leave, endTime]       → "leaving"
 *  - outside the track: not rendered
 * The window durations come from the registry and match the durations the
 * overlays' OWN code uses, so driving the `phase` prop from this makes the
 * component play its real entrance/exit (its CSS keyframes or framer-motion
 * variants) exactly like the live streamout page.
 */
export function getOverlayAnimFrame(
  time: number,
  track: Track,
  anim?: OverlayAnimConfig
): OverlayAnimFrame {
  if (time < track.startTime || time > track.endTime)
    return { rendered: false, phase: null, progress: 0 };
  // Registry durations are expressed in milliseconds; convert to seconds so
  // they can be compared against timeline times.
  const enter = (anim?.enter ?? 0) / 1000;
  const leave = (anim?.leave ?? 0) / 1000;
  if (leave > 0 && time > track.endTime - leave) {
    return {
      rendered: true,
      phase: "leaving",
      progress: Math.min(1, (time - (track.endTime - leave)) / leave),
    };
  }
  if (enter > 0 && time < track.startTime + enter) {
    return {
      rendered: true,
      phase: "entering",
      progress: Math.min(1, (time - track.startTime) / enter),
    };
  }
  return { rendered: true, phase: "entered", progress: 0 };
}

/** Updates (or creates) a marker at the given time with a single prop change. */
export function setPropAt(
  timeline: TimelineState,
  overlayId: string,
  time: number,
  key: string,
  value: any
): TimelineState {
  const track = timeline.tracks.find((t) => t.overlayId === overlayId);
  if (!track) return timeline;
  const fps = timeline.fps;
  const localTime = time - track.startTime;
  if (localTime < 0 || localTime > track.endTime - track.startTime)
    return timeline;
  const markerTime = roundToFrame(
    Math.max(0, Math.min(localTime, track.endTime - track.startTime)),
    fps
  );
  const snap = 1 / (fps * 2);
  const currentProps = interpolateProps(track, time) ?? {};

  let markers: Marker[];
  const existingIdx = track.markers.findIndex(
    (m) => Math.abs(m.time - markerTime) < snap
  );
  if (existingIdx >= 0) {
    markers = track.markers.map((m, i) =>
      i === existingIdx ? { ...m, props: { ...m.props, [key]: value } } : m
    );
  } else {
    markers = [
      ...track.markers,
      { time: markerTime, props: { ...currentProps, [key]: value } },
    ].sort((a, b) => a.time - b.time);
  }

  return {
    ...timeline,
    tracks: timeline.tracks.map((t) =>
      t.overlayId === overlayId ? { ...t, markers } : t
    ),
  };
}

/** Adds a marker at the given time (snapped to a frame) if one isn't already there. */
export function addMarkerAt(
  timeline: TimelineState,
  overlayId: string,
  time: number
): TimelineState {
  const track = timeline.tracks.find((t) => t.overlayId === overlayId);
  if (!track) return timeline;
  const fps = timeline.fps;
  const localTime = time - track.startTime;
  if (localTime < 0 || localTime > track.endTime - track.startTime)
    return timeline;
  const markerTime = roundToFrame(
    Math.max(0, Math.min(localTime, track.endTime - track.startTime)),
    fps
  );
  const snap = 1 / (fps * 2);
  if (track.markers.some((m) => Math.abs(m.time - markerTime) < snap))
    return timeline;
  const currentProps = interpolateProps(track, time) ?? {};
  const markers = [
    ...track.markers,
    { time: markerTime, props: { ...currentProps } },
  ].sort((a, b) => a.time - b.time);
  return {
    ...timeline,
    tracks: timeline.tracks.map((t) =>
      t.overlayId === overlayId ? { ...t, markers } : t
    ),
  };
}

/** Removes a marker at the given time (snapped to a frame) if one exists. */
export function deleteMarkerAt(
  timeline: TimelineState,
  overlayId: string,
  time: number
): TimelineState {
  const track = timeline.tracks.find((t) => t.overlayId === overlayId);
  if (!track) return timeline;
  const fps = timeline.fps;
  const markerTime = roundToFrame(time - track.startTime, fps);
  const snap = 1 / (fps * 2);
  const markers = track.markers.filter(
    (m) => Math.abs(m.time - markerTime) >= snap
  );
  return {
    ...timeline,
    tracks: timeline.tracks.map((t) =>
      t.overlayId === overlayId ? { ...t, markers } : t
    ),
  };
}
"use client";

import { useEffect, useState, useRef } from "react";
import { overlays, overlayImports, overlayMap } from "@/user/overlays/registry";
import type { AnimationPhase } from "@/user/overlays/registry";
import {
  interpolateProps,
  isVisibleAt,
  getOverlayAnimFrame,
  overlayAnimStyle,
  type Track,
  type TimelineState,
} from "@/lib/replay";

function Renderer({
  tracks,
  time,
}: {
  tracks: Track[];
  time: number;
}) {
  const [loaded, setLoaded] = useState<Record<string, React.ComponentType<any>>>({});

  useEffect(() => {
    for (const track of tracks) {
      if (!loaded[track.overlayId]) {
        const imp = overlayImports[track.overlayId];
        if (imp) {
          imp().then((mod) => {
            setLoaded((prev) => ({ ...prev, [track.overlayId]: mod.default }));
          });
        }
      }
    }
  }, [tracks, loaded]);

  const visible = tracks
    .filter((track) => {
      if (!isVisibleAt(track, time)) return false;
      return getOverlayAnimFrame(
        time,
        track,
        overlayMap[track.overlayId]?.animation
      ).rendered;
    })
    .sort((a, b) => {
      const aP = overlayMap[a.overlayId]?.priority ?? 0;
      const bP = overlayMap[b.overlayId]?.priority ?? 0;
      return bP - aP;
    });

  return (
    <>
      {visible.map((track) => {
        const props = interpolateProps(track, time);
        if (!props) return null;
        const Component = loaded[track.overlayId];
        if (!Component) return null;
        const config = overlayMap[track.overlayId];
        const animFrame = getOverlayAnimFrame(time, track, config?.animation);
        return (
          <div
            key={track.overlayId}
            className="absolute inset-0"
            style={{
              zIndex: config?.priority ?? 0,
              ...overlayAnimStyle(animFrame),
            }}
          >
            <Component
              phase="entered"
              transitionKey={0}
              useApi={false}
              {...props}
            />
          </div>
        );
      })}
    </>
  );
}

export default function ReplayRenderPage() {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [time, setTime] = useState(0);
  const [ready, setReady] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.body.style.background = "transparent";
    document.documentElement.style.background = "transparent";
  }, []);

  // Listen for messages from the parent page
  useEffect(() => {
    const handler = (e: MessageEvent) => {
      if (e.data?.type === "set-time") {
        setTime(e.data.time);
        if (e.data.timeline?.tracks) {
          setTracks(e.data.timeline.tracks);
        }
      }
      if (e.data?.type === "set-ready") {
        setReady(true);
      }
    };
    window.addEventListener("message", handler);
    // Signal ready to parent
    window.parent.postMessage({ type: "render-ready" }, "*");
    return () => window.removeEventListener("message", handler);
  }, []);

  return (
    <div
      ref={containerRef}
      className="w-screen h-screen relative overflow-hidden"
      style={{ background: "transparent", width: 1920, height: 1080 }}
    >
      <Renderer tracks={tracks} time={time} />
    </div>
  );
}

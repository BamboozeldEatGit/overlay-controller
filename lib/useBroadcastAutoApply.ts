"use client";

import { useEffect, useRef } from "react";
import { store } from "./store";
import { fetchVmixState } from "./vmix";
import { ObsWebSocketClient } from "./obs";

export function useBroadcastAutoApply() {
  const prevActiveRef = useRef<string | null>(null);
  const pendingRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const obsClientRef = useRef<ObsWebSocketClient | null>(null);

  useEffect(() => {
    const mode = store.getState().broadcastMode;

    if (mode === "obs") {
      const { obsUrl, obsPassword } = store.getState();
      const client = new ObsWebSocketClient(obsUrl, obsPassword);
      obsClientRef.current = client;

      let connected = false;

      client.setOnStatusChange((isConnected) => {
        connected = isConnected;
      });

      client.setOnEvent((eventType, eventData) => {
        if (store.getState().broadcastMode !== "obs") return;
        if (eventType === "CurrentProgramSceneChanged") {
          const uuid = eventData.sceneUuid ?? eventData.sceneName;
          if (uuid && uuid !== prevActiveRef.current) {
            prevActiveRef.current = uuid;
            store.setBroadcastActiveKey(uuid);
            // Reset the transition-video-ended flag so the new scene waits for its own stinger
            store.resetSceneTransitionVideoEnded();
            applyConfigForScene(uuid);
          }
        }
        if (eventType === "SceneTransitionVideoEnded") {
          store.setSceneTransitionVideoEnded();
        }
      });

      let pollTimer: ReturnType<typeof setInterval>;

      function applyConfigForScene(uuid: string) {
        const configs = store.getState().inputOverlayConfigs;
        const config = configs[uuid];
        if (config && config.autoApply !== false) {
          const delay = config.transitionDelay ?? 0;
          if (pendingRef.current) clearTimeout(pendingRef.current);
          if (delay > 0) {
            pendingRef.current = setTimeout(() => {
              store.applyInputOverlayConfig(uuid);
              pendingRef.current = null;
            }, delay);
          } else {
            store.applyInputOverlayConfig(uuid);
          }
        }
      }

      async function connectAndPoll() {
        try {
          await client.connect();
          connected = true;
          store.setObsConnected(true);
          const program = await client.getCurrentProgramScene();
          if (program && program.sceneUuid !== prevActiveRef.current) {
            prevActiveRef.current = program.sceneUuid;
            store.setBroadcastActiveKey(program.sceneUuid);
            applyConfigForScene(program.sceneUuid);
          }
        } catch {
          store.setObsConnected(false);
        }

        pollTimer = setInterval(async () => {
          if (store.getState().broadcastMode !== "obs") return;
          if (!connected) {
            try {
              await client.connect();
              connected = true;
              store.setObsConnected(true);
            } catch {
              return;
            }
          }
          try {
            const program = await client.getCurrentProgramScene();
            if (program) {
              const uuid = program.sceneUuid;
              if (uuid !== prevActiveRef.current) {
                prevActiveRef.current = uuid;
                store.setBroadcastActiveKey(uuid);
                applyConfigForScene(uuid);
              }
            }
          } catch {
            connected = false;
            store.setObsConnected(false);
          }
        }, 3000);
      }

      connectAndPoll();

      return () => {
        clearInterval(pollTimer);
        if (pendingRef.current) clearTimeout(pendingRef.current);
        client.disconnect();
        obsClientRef.current = null;
      };
    }

    async function poll() {
      if (store.getState().broadcastMode !== "vmix") return;
      try {
        const vmix = await fetchVmixState();
        const active = vmix.activeInputKey;
        if (active && active !== prevActiveRef.current) {
          prevActiveRef.current = active;
          store.setBroadcastActiveKey(active);
          const configs = store.getState().inputOverlayConfigs;
          const config = configs[active];
          if (config && config.autoApply !== false) {
            const delay = config.transitionDelay ?? 0;
            if (pendingRef.current) clearTimeout(pendingRef.current);
            if (delay > 0) {
              pendingRef.current = setTimeout(() => {
                store.applyInputOverlayConfig(active);
                pendingRef.current = null;
              }, delay);
            } else {
              store.applyInputOverlayConfig(active);
            }
          }
        }
      } catch {}
    }

    poll();
    const interval = setInterval(poll, 500);
    return () => {
      clearInterval(interval);
      if (pendingRef.current) clearTimeout(pendingRef.current);
    };
  }, []);
}

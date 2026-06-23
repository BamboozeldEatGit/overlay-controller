"use client";

import { useEffect, useRef } from "react";
import { store } from "./store";
import { fetchVmixState } from "./vmix";

export function useVmixAutoApply() {
  const prevActiveRef = useRef<string | null>(null);
  const pendingRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;

    async function poll() {
      try {
        const vmix = await fetchVmixState();
        const active = vmix.activeInputKey;

        if (active && active !== prevActiveRef.current) {
          prevActiveRef.current = active;
          // Always update the store with the active input key
          store.setVmixActiveInputKey(active);
          const configs = store.getState().inputOverlayConfigs;
          const config = configs[active];
          if (config && config.autoApply !== false) {
            const delay = config.transitionDelay ?? 0;
            // Clear any pending apply from a previous change
            if (pendingRef.current) {
              clearTimeout(pendingRef.current);
            }
            // Apply the config after the transition delay so the overlays
            // appear after vMix finishes its video transition.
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
    interval = setInterval(poll, 500);
    return () => {
      clearInterval(interval);
      if (pendingRef.current) clearTimeout(pendingRef.current);
    };
  }, []);
}
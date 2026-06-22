"use client";

import { useEffect, useRef } from "react";
import { store } from "./store";
import { fetchVmixState } from "./vmix";

export function useVmixAutoApply() {
  const prevActiveRef = useRef<string | null>(null);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;

    async function poll() {
      try {
        const vmix = await fetchVmixState();
        const active = vmix.activeInputKey;

        if (active && active !== prevActiveRef.current) {
          prevActiveRef.current = active;
          const configs = store.getState().inputOverlayConfigs;
          const config = configs[active];
          if (config && config.autoApply !== false) {
            store.applyInputOverlayConfig(active);
          }
        }
      } catch {}
    }

    poll();
    interval = setInterval(poll, 500);
    return () => clearInterval(interval);
  }, []);
}
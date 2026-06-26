export interface ObsScene {
  sceneName: string;
  sceneUuid: string;
}

export interface ObsState {
  scenes: ObsScene[];
  programSceneUuid: string | null;
  programSceneName: string | null;
}

interface PendingRequest {
  resolve: (data: any) => void;
  reject: (err: Error) => void;
}

const WS_CLOSE_AUTH_FAILED = 4009;
const WS_CLOSE_UNSUPPORTED_RPC = 4010;

export class ObsWebSocketClient {
  private ws: WebSocket | null = null;
  private pending = new Map<string, PendingRequest>();
  private reqCounter = 0;
  private identified = false;
  private url: string;
  private password: string;
  private onEvent: ((type: string, data: any) => void) | null = null;
  private onStatusChange: ((connected: boolean) => void) | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(url: string, password: string) {
    this.url = url;
    this.password = password;
  }

  setUrl(url: string) { this.url = url; }
  setPassword(password: string) { this.password = password; }

  setOnEvent(cb: (type: string, data: any) => void) { this.onEvent = cb; }
  setOnStatusChange(cb: (connected: boolean) => void) { this.onStatusChange = cb; }

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.ws) this.disconnect();
      this.identified = false;
      this.pending.clear();

      try {
        this.ws = new WebSocket(this.url, "obswebsocket.json");
      } catch (err) {
        reject(err);
        return;
      }

      const timeout = setTimeout(() => {
        reject(new Error("Connection timeout"));
        this.disconnect();
      }, 5000);

      this.ws.onopen = () => {};
      this.ws.onerror = () => {
        clearTimeout(timeout);
        reject(new Error("WebSocket connection error"));
        this.onStatusChange?.(false);
      };
      this.ws.onclose = (ev) => {
        clearTimeout(timeout);
        this.identified = false;
        this.onStatusChange?.(false);
        if (ev.code === WS_CLOSE_AUTH_FAILED) {
          reject(new Error("Authentication failed"));
        } else if (ev.code === WS_CLOSE_UNSUPPORTED_RPC) {
          reject(new Error("Unsupported RPC version"));
        }
      };
      this.ws.onmessage = async (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          await this.handleMessage(msg);
          if (msg.op === 2) {
            clearTimeout(timeout);
            this.onStatusChange?.(true);
            resolve();
          }
        } catch (err: any) {
          clearTimeout(timeout);
          reject(err);
        }
      };
    });
  }

  disconnect() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
    this.identified = false;
    this.pending.clear();
    this.onStatusChange?.(false);
  }

  private async handleMessage(msg: { op: number; d: any }) {
    if (msg.op === 0) {
      await this.handleHello(msg.d);
    } else if (msg.op === 2) {
      this.identified = true;
    } else if (msg.op === 5) {
      this.handleEvent(msg.d);
    } else if (msg.op === 7) {
      this.handleResponse(msg.d);
    }
  }

  private async handleHello(d: any) {
    const rpcVersion = d.rpcVersion ?? 1;
    const auth = d.authentication;

    const identify: any = {
      op: 1,
      d: {
        rpcVersion: Math.min(rpcVersion, 1),
        eventSubscriptions: (1 << 0) | (1 << 1) | (1 << 3), // General | Scenes | Transitions
      },
    };

    if (auth && this.password) {
      const enc = new TextEncoder();
      const pwHash = await crypto.subtle.digest("SHA-256", enc.encode(this.password + auth.salt));
      const secret = btoa(String.fromCharCode(...new Uint8Array(pwHash)));
      const authStr = secret + auth.challenge;
      const authHash = await crypto.subtle.digest("SHA-256", enc.encode(authStr));
      const authChallenge = btoa(String.fromCharCode(...new Uint8Array(authHash)));
      identify.d.authentication = authChallenge;
    } else if (auth && !this.password) {
      identify.d.authentication = "";
    }

    this.ws?.send(JSON.stringify(identify));
  }

  private handleEvent(d: any) {
    this.onEvent?.(d.eventType, d.eventData ?? {});
  }

  private handleResponse(d: any) {
    const reqId = d.requestId;
    const pending = this.pending.get(reqId);
    if (!pending) return;
    this.pending.delete(reqId);
    if (d.requestStatus?.result) {
      pending.resolve(d.responseData ?? {});
    } else {
      pending.reject(new Error(d.requestStatus?.comment ?? "Request failed"));
    }
  }

  sendRequest(requestType: string, requestData?: Record<string, any>): Promise<any> {
    return new Promise((resolve, reject) => {
      if (!this.ws || !this.identified) {
        reject(new Error("Not connected"));
        return;
      }
      const reqId = `req_${++this.reqCounter}`;
      this.pending.set(reqId, { resolve, reject });
      this.ws.send(JSON.stringify({
        op: 6,
        d: {
          requestType,
          requestId: reqId,
          requestData: requestData ?? {},
        },
      }));
    });
  }

  async getSceneList(): Promise<ObsScene[]> {
    const data = await this.sendRequest("GetSceneList");
    return (data.scenes ?? []).map((s: any) => ({
      sceneName: s.sceneName ?? "Unknown",
      sceneUuid: s.sceneUuid ?? s.sceneName ?? crypto.randomUUID(),
    }));
  }

  async getCurrentProgramScene(): Promise<{ sceneName: string; sceneUuid: string } | null> {
    const data = await this.sendRequest("GetCurrentProgramScene");
    const sceneName = data.currentProgramSceneName ?? data.sceneName;
    const sceneUuid = data.currentProgramSceneUuid ?? data.sceneUuid;
    if (sceneName) {
      return { sceneName, sceneUuid: sceneUuid ?? sceneName };
    }
    return null;
  }

  async getCurrentPreviewScene(): Promise<{ sceneName: string; sceneUuid: string } | null> {
    const data = await this.sendRequest("GetCurrentPreviewScene");
    const sceneName = data.currentPreviewSceneName ?? data.sceneName;
    const sceneUuid = data.currentPreviewSceneUuid ?? data.sceneUuid;
    if (sceneName) {
      return { sceneName, sceneUuid: sceneUuid ?? sceneName };
    }
    return null;
  }

  get isConnected() { return this.ws !== null && this.identified; }

  async getTransitionList(): Promise<{ transitionName: string; transitionKind: string }[]> {
    const data = await this.sendRequest("GetSceneTransitionList");
    return (data.transitions ?? []).map((t: any) => ({
      transitionName: t.transitionName ?? "Unknown",
      transitionKind: t.transitionKind ?? "",
    }));
  }

  async setCurrentProgramScene(sceneUuid: string, sceneName?: string): Promise<void> {
    await this.sendRequest("SetCurrentProgramScene", { sceneUuid, ...(sceneName ? { sceneName } : {}) });
  }

  async getCurrentSceneTransition(): Promise<{ transitionName: string; transitionDuration: number }> {
    const data = await this.sendRequest("GetCurrentSceneTransition");
    return {
      transitionName: data.transitionName ?? "Cut",
      transitionDuration: data.transitionDuration ?? 300,
    };
  }

  async setCurrentSceneTransition(transitionName: string): Promise<void> {
    await this.sendRequest("SetCurrentSceneTransition", { transitionName });
  }

  async setCurrentSceneTransitionDuration(transitionDuration: number): Promise<void> {
    await this.sendRequest("SetCurrentSceneTransitionDuration", { transitionDuration });
  }
}

export function getObsClient() {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem("vmix-ov-state-v2");
  if (!raw) return null;
  try {
    const state = JSON.parse(raw);
    const url = state.obsUrl || "ws://localhost:4455";
    const password = state.obsPassword || "";
    return new ObsWebSocketClient(url, password);
  } catch {
    return null;
  }
}

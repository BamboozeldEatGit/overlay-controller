import { createServer } from "http";
import { Server } from "socket.io";

const PORT = process.env.SOCKET_PORT ? parseInt(process.env.SOCKET_PORT) : 3002;
const VMIX_URL = process.env.VMIX_URL || "http://127.0.0.1:8088/api";
const VMIX_POLL_MS = process.env.VMIX_POLL_MS ? parseInt(process.env.VMIX_POLL_MS) : 500;
const OBS_RECONNECT_MS = 5000;
const BROWSER_TITLE_PREFIX = "Overlay ";

const httpServer = createServer();
const io = new Server(httpServer, {
  cors: { origin: "*" },
});

// ---------------------------------------------------------------------------
// Shared store relay (multi-browser state sync) — kept from before
// ---------------------------------------------------------------------------
let relayState = null;

// ---------------------------------------------------------------------------
// Hub configuration (pushed by browser clients)
// ---------------------------------------------------------------------------
let hubConfig = {
  broadcastMode: "vmix",
  obsUrl: "ws://localhost:4455",
  obsPassword: "",
  origin: "http://localhost:3001",
};

// ---------------------------------------------------------------------------
// vMix (HTTP API — polled server-side, fast)
// ---------------------------------------------------------------------------
let vmixState = {
  connected: false,
  url: VMIX_URL,
  inputs: [],
  activeInputKey: null,
  previewInputNumber: null,
  activeInputNumber: null,
};
let lastVmixJson = "";

// ---------------------------------------------------------------------------
// OBS (obs-websocket v5 — event driven)
// ---------------------------------------------------------------------------
let obsState = {
  connected: false,
  url: hubConfig.obsUrl,
  scenes: [],
  programSceneUuid: null,
  programSceneName: null,
  previewSceneUuid: null,
  previewSceneName: null,
};
let lastObsJson = "";

class ObsClient {
  constructor(url, password) {
    this.url = url;
    this.password = password;
    this.ws = null;
    this.pending = new Map();
    this.reqCounter = 0;
    this.identified = false;
    this.onEvent = null;
    this.onStatus = null;
    this.connecting = false;
  }

  connect() {
    if (this.connecting) return Promise.reject(new Error("already connecting"));
    this.connecting = true;
    return new Promise((resolve, reject) => {
      if (this.ws) {
        try { this.ws.close(); } catch {}
        this.ws = null;
      }
      this.identified = false;
      this.pending.clear();

      let ws;
      try {
        ws = new WebSocket(this.url, "obswebsocket.json");
      } catch (err) {
        this.connecting = false;
        reject(err);
        return;
      }
      this.ws = ws;

      const timeout = setTimeout(() => {
        this.connecting = false;
        reject(new Error("Connection timeout"));
        try { ws.close(); } catch {}
      }, 5000);

      ws.onopen = () => {};
      ws.onerror = () => {
        clearTimeout(timeout);
        this.connecting = false;
        reject(new Error("WebSocket connection error"));
        this.onStatus && this.onStatus(false);
      };
      ws.onclose = () => {
        clearTimeout(timeout);
        this.connecting = false;
        this.identified = false;
        this.onStatus && this.onStatus(false);
      };
      ws.onmessage = async (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          await this.handleMessage(msg);
          if (msg.op === 2) {
            clearTimeout(timeout);
            this.connecting = false;
            this.onStatus && this.onStatus(true);
            resolve();
          }
        } catch (err) {
          clearTimeout(timeout);
          this.connecting = false;
          reject(err);
        }
      };
    });
  }

  disconnect() {
    if (this.ws) {
      try { this.ws.close(); } catch {}
      this.ws = null;
    }
    this.identified = false;
    this.pending.clear();
  }

  async handleMessage(msg) {
    if (msg.op === 0) await this.handleHello(msg.d);
    else if (msg.op === 2) this.identified = true;
    else if (msg.op === 5) this.onEvent && this.onEvent(msg.d.eventType, msg.d.eventData ?? {});
    else if (msg.op === 7) this.handleResponse(msg.d);
  }

  async handleHello(d) {
    const rpcVersion = d.rpcVersion ?? 1;
    const auth = d.authentication;
    const identify = {
      op: 1,
      d: {
        rpcVersion: Math.min(rpcVersion, 1),
        eventSubscriptions: (1 << 0) | (1 << 1) | (1 << 2) | (1 << 3) | (1 << 5) | (1 << 6) | (1 << 7),
      },
    };
    if (auth && this.password) {
      const enc = new TextEncoder();
      const pwHash = await crypto.subtle.digest("SHA-256", enc.encode(this.password + auth.salt));
      const secret = Buffer.from(new Uint8Array(pwHash)).toString("base64");
      const authStr = secret + auth.challenge;
      const authHash = await crypto.subtle.digest("SHA-256", enc.encode(authStr));
      const authChallenge = Buffer.from(new Uint8Array(authHash)).toString("base64");
      identify.d.authentication = authChallenge;
    } else if (auth && !this.password) {
      identify.d.authentication = "";
    }
    this.ws && this.ws.send(JSON.stringify(identify));
  }

  handleResponse(d) {
    const pending = this.pending.get(d.requestId);
    if (!pending) return;
    this.pending.delete(d.requestId);
    if (d.requestStatus?.result) pending.resolve(d.responseData ?? {});
    else pending.reject(new Error(d.requestStatus?.comment ?? "Request failed"));
  }

  sendRequest(requestType, requestData = {}) {
    return new Promise((resolve, reject) => {
      if (!this.ws || !this.identified) {
        reject(new Error("Not connected"));
        return;
      }
      const reqId = "req_" + (++this.reqCounter);
      this.pending.set(reqId, { resolve, reject });
      this.ws.send(JSON.stringify({ op: 6, d: { requestType, requestId: reqId, requestData } }));
    });
  }

  async getSceneList() {
    const data = await this.sendRequest("GetSceneList");
    return (data.scenes ?? []).map((s) => ({
      sceneName: s.sceneName ?? "Unknown",
      sceneUuid: s.sceneUuid ?? s.sceneName,
    }));
  }

  async getCurrentProgramScene() {
    const data = await this.sendRequest("GetCurrentProgramScene");
    const name = data.currentProgramSceneName ?? data.sceneName ?? null;
    const uuid = data.currentProgramSceneUuid ?? data.sceneUuid ?? name;
    return name ? { sceneName: name, sceneUuid: uuid } : null;
  }

  async getCurrentPreviewScene() {
    const data = await this.sendRequest("GetCurrentPreviewScene");
    const name = data.currentPreviewSceneName ?? data.sceneName ?? null;
    const uuid = data.currentPreviewSceneUuid ?? data.sceneUuid ?? name;
    return name ? { sceneName: name, sceneUuid: uuid } : null;
  }

  async setCurrentPreviewScene(sceneName) {
    await this.sendRequest("SetCurrentPreviewScene", { sceneName });
  }

  async setCurrentProgramScene(sceneName) {
    await this.sendRequest("SetCurrentProgramScene", { sceneName });
  }

  async triggerStudioModeTransition() {
    await this.sendRequest("TriggerStudioModeTransition", {});
  }

  async getSceneItemList(sceneName) {
    const data = await this.sendRequest("GetSceneItemList", { sceneName });
    return data.sceneItems ?? [];
  }

  async getInputSettings(inputUuid, inputName) {
    return this.sendRequest("GetInputSettings", {
      ...(inputUuid ? { inputUuid } : {}),
      ...(inputName ? { inputName } : {}),
    });
  }

  async getInputList() {
    const data = await this.sendRequest("GetInputList");
    return data.inputs ?? [];
  }

  async pressInputPropertiesButton(inputUuid, propertyName) {
    await this.sendRequest("PressInputPropertiesButton", {
      inputUuid,
      propertyName,
    });
  }

  async createInput(inputName, inputKind, inputSettings, sceneName) {
    const data = await this.sendRequest("CreateInput", {
      inputName,
      inputKind,
      inputSettings,
      ...(sceneName ? { sceneName } : {}),
    });
    return data.inputUuid ?? data.sourceUuid;
  }

  async createSceneItem(sceneName, sourceName) {
    const data = await this.sendRequest("CreateSceneItem", { sceneName, sourceName });
    return data.sceneItemId;
  }

  async setSceneItemIndex(sceneName, sceneItemId, sceneItemIndex) {
    await this.sendRequest("SetSceneItemIndex", { sceneName, sceneItemId, sceneItemIndex });
  }

  get isConnected() {
    return !!this.ws && this.identified;
  }
}

let obsClient = null;

// ---------------------------------------------------------------------------
// vMix XML parsing (subset)
// ---------------------------------------------------------------------------
function parseVmix(xml) {
  const inputs = [];
  const re = /<input\b[^>]*>/g;
  let m;
  while ((m = re.exec(xml))) {
    const tag = m[0];
    const key = / key="([^"]*)"/.exec(tag)?.[1] ?? null;
    const number = parseInt(/ number="([^"]*)"/.exec(tag)?.[1] ?? "0", 10) || 0;
    const type = / type="([^"]*)"/.exec(tag)?.[1] ?? "";
    const title = / title="([^"]*)"/.exec(tag)?.[1] ?? "";
    const state = / state="([^"]*)"/.exec(tag)?.[1] ?? "";
    inputs.push({ key, number, type, title, state });
  }
  const am = /<active>([^<]*)<\/active>/.exec(xml);
  const pm = /<preview>([^<]*)<\/preview>/.exec(xml);
  const activeNumber = am ? parseInt(am[1], 10) : null;
  const previewNumber = pm ? parseInt(pm[1], 10) : null;
  const activeInputKey = inputs.find((i) => i.number === activeNumber)?.key ?? null;
  return { inputs, activeInputKey, activeInputNumber: activeNumber, previewInputNumber: previewNumber };
}

// ---------------------------------------------------------------------------
// vMix polling
// ---------------------------------------------------------------------------
async function pollVmix() {
  try {
    const res = await fetch(VMIX_URL, { cache: "no-store" });
    const text = await res.text();
    if (!res.ok || !text.includes("<vmix")) {
      if (vmixState.connected) {
        vmixState = { ...vmixState, connected: false, inputs: [], activeInputKey: null, previewInputNumber: null, activeInputNumber: null };
        emitVmix();
      }
      return;
    }
    const parsed = parseVmix(text);
    const next = {
      connected: true,
      url: VMIX_URL,
      inputs: parsed.inputs,
      activeInputKey: parsed.activeInputKey,
      previewInputNumber: parsed.previewInputNumber,
      activeInputNumber: parsed.activeInputNumber,
    };
    const json = JSON.stringify(next);
    if (json !== lastVmixJson) {
      lastVmixJson = json;
      vmixState = next;
      emitVmix();
    }
    scanVmixOnlyNeeded(parsed.inputs);
  } catch {
    if (vmixState.connected) {
      vmixState = { ...vmixState, connected: false, inputs: [], activeInputKey: null, previewInputNumber: null, activeInputNumber: null };
      emitVmix();
    }
  }
}

function emitVmix() {
  io.emit("vmix:state", vmixState);
}

async function vmixCommand(params) {
  const qs = new URLSearchParams(params).toString();
  const res = await fetch(`${VMIX_URL}/?${qs}`, { cache: "no-store" });
  return res;
}

async function vmixSetPreviewInput(input) {
  await vmixCommand({ Function: "PreviewInput", Input: input });
}

async function vmixCut() {
  await vmixCommand({ Function: "Cut" });
}

async function vmixTransition(input) {
  // Set the preview input then cut preview -> program
  await vmixSetPreviewInput(input);
  await vmixCut();
}

async function vmixResetInput(inputKey) {
  await vmixCommand({ Function: "ResetInput", Input: inputKey });
}

// Refresh every overlay browser source in the active broadcast software
async function refreshOverlaySources() {
  const kind = hubConfig.broadcastMode;
  if (kind === "obs") {
    if (!obsClient?.isConnected) return { ok: false, error: "OBS not connected" };
    const inputs = await obsClient.getInputList();
    const browsers = inputs.filter((i) => i.inputKind === "browser_source");
    for (const b of browsers) {
      try {
        await obsClient.pressInputPropertiesButton(b.inputUuid, "refreshnocache");
      } catch {}
    }
    return { ok: true, count: browsers.length };
  }
  // vMix: reload each Browser input
  const browsers = vmixState.inputs.filter((i) => i.type === "Browser");
  for (const b of browsers) {
    try {
      await vmixResetInput(b.key);
    } catch {}
  }
  return { ok: true, count: browsers.length };
}

// ---------------------------------------------------------------------------
// OBS connection + events
// ---------------------------------------------------------------------------
async function refreshObsState() {
  if (!obsClient || !obsClient.isConnected) return;
  try {
    const [scenes, program, preview] = await Promise.all([
      obsClient.getSceneList(),
      obsClient.getCurrentProgramScene(),
      obsClient.getCurrentPreviewScene(),
    ]);
    const next = {
      connected: true,
      url: hubConfig.obsUrl,
      scenes,
      programSceneUuid: program?.sceneUuid ?? null,
      programSceneName: program?.sceneName ?? null,
      previewSceneUuid: preview?.sceneUuid ?? null,
      previewSceneName: preview?.sceneName ?? null,
    };
    const json = JSON.stringify(next);
    if (json !== lastObsJson) {
      lastObsJson = json;
      obsState = next;
      io.emit("obs:state", obsState);
    }
    scanObsNeeded(scenes);
  } catch {
    // transient request failure; keep last known state
  }
}

async function connectObsAndSync() {
  if (obsClient) obsClient.disconnect();
  const client = new ObsClient(hubConfig.obsUrl, hubConfig.obsPassword);
  obsClient = client;

  client.onStatus = (connected) => {
    const next = { ...obsState, connected, url: hubConfig.obsUrl };
    const json = JSON.stringify(next);
    if (json !== lastObsJson) {
      lastObsJson = json;
      obsState = next;
      io.emit("obs:state", obsState);
    }
  };

  client.onEvent = async (eventType, eventData) => {
    io.emit("obs:event", { type: eventType, data: eventData });
    if (eventType === "CurrentProgramSceneChanged" || eventType === "CurrentPreviewSceneChanged") {
      await refreshObsState();
    } else if (
      eventType === "SceneListChanged" ||
      eventType === "SceneItemCreated" ||
      eventType === "SceneItemRemoved" ||
      eventType === "InputCreated" ||
      eventType === "InputRemoved" ||
      eventType === "CurrentSceneCollectionChanged"
    ) {
      await refreshObsState();
    }
  };

  (async function keepAlive() {
    while (true) {
      if (!obsClient || obsClient !== client) return;
      if (!client.isConnected) {
        try {
          await client.connect();
          await refreshObsState();
        } catch {}
      }
      await new Promise((r) => setTimeout(r, OBS_RECONNECT_MS));
    }
  })();
}

// ---------------------------------------------------------------------------
// Missing browser-source detection (permission-gated)
// ---------------------------------------------------------------------------
let vmixMissing = [];
let obsMissing = [];
let missingBrowsers = [];
let lastMissingJson = "";
let ignoredAdds = new Set();

function normalizeUrl(url) {
  return url.replace(/\/+$/, "");
}

function sortMissing(list) {
  return [...list].sort((a, b) => (a.kind === b.kind ? a.id.localeCompare(b.id) : a.kind.localeCompare(b.kind)));
}

function updateMissing(kind, missing) {
  if (kind === "obs") obsMissing = missing;
  else vmixMissing = missing;
  const merged = sortMissing([...obsMissing, ...vmixMissing]);
  const json = JSON.stringify(merged);
  if (json === lastMissingJson) return;
  lastMissingJson = json;
  missingBrowsers = merged;
  io.emit("browser:needed", missingBrowsers);
}

async function scanObsNeeded(scenes) {
  if (!obsClient || !obsClient.isConnected || !hubConfig.origin) return;
  const origin = normalizeUrl(hubConfig.origin);
  try {
    const missing = [];
    for (let i = 0; i < scenes.length; i++) {
      const scene = scenes[i];
      const expected = `${origin}/${i + 1}`;
      const items = await obsClient.getSceneItemList(scene.sceneName);
      let covered = false;
      for (const item of items) {
        if (
          item.inputKind !== "browser_source" &&
          item.itemKind !== "browser_source" &&
          !item.sourceName?.startsWith(BROWSER_TITLE_PREFIX)
        ) {
          continue;
        }
        try {
          const settings = await obsClient.getInputSettings(item.inputUuid, item.sourceName);
          const url = settings.inputSettings?.url ?? "";
          if (url.startsWith(`${origin}/`) || item.sourceName?.startsWith(BROWSER_TITLE_PREFIX)) {
            covered = true;
            break;
          }
        } catch {}
      }
      if (!covered) {
        const id = `obs:${scene.sceneUuid}`;
        if (!ignoredAdds.has(id)) {
          missing.push({ kind: "obs", id, label: scene.sceneName, url: expected });
        }
      }
    }
    updateMissing("obs", missing);
  } catch {}
}

function scanVmixOnlyNeeded(inputs) {
  if (!hubConfig.origin) return;
  const origin = normalizeUrl(hubConfig.origin);
  const missing = [];
  for (const input of inputs) {
    if (input.type === "Browser") continue;
    const expectedTitle = `${BROWSER_TITLE_PREFIX}${input.number}`;
    const exists = inputs.some(
      (i) => i.type === "Browser" && i.title === expectedTitle
    );
    if (!exists) {
      const id = `vmix:${input.key}`;
      if (!ignoredAdds.has(id)) {
        missing.push({
          kind: "vmix",
          id,
          label: `${input.title} (#${input.number})`,
          url: `${origin}/${input.number}`,
        });
      }
    }
  }
  updateMissing("vmix", missing);
}

// ---------------------------------------------------------------------------
// Adding browser sources (only after user approval)
// ---------------------------------------------------------------------------
async function findObsInputByName(name) {
  // GetInputList occasionally returns stale/empty results right after a create;
  // retry a couple of times before giving up.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const inputs = await obsClient.getInputList();
      const match = inputs.find((s) => s.inputName === name);
      if (match) return match;
    } catch {}
    await new Promise((r) => setTimeout(r, 120));
  }
  return null;
}

async function ensureObsInput(inputName, url, sceneName) {
  // Reuse an existing input if one already exists (OBS inputs are global across
  // scenes) — otherwise create it. If creation fails because a source with that
  // name appeared in the meantime, fall back to reusing it.
  const existing = await findObsInputByName(inputName);
  if (existing) {
    try {
      await obsClient.sendRequest("SetInputSettings", {
        inputUuid: existing.inputUuid,
        inputSettings: { url },
        overlay: true,
      });
    } catch {}
    return existing.inputUuid;
  }
  try {
    const created = await obsClient.createInput(inputName, "browser_source", {
      url,
      width: 1920,
      height: 1080,
    }, sceneName);
    return created;
  } catch (err) {
    const again = await findObsInputByName(inputName);
    if (again) {
      try {
        await obsClient.sendRequest("SetInputSettings", {
          inputUuid: again.inputUuid,
          inputSettings: { url },
          overlay: true,
        });
      } catch {}
      return again.inputUuid;
    }
    throw err;
  }
}

async function addObsBrowser(item) {
  const i = parseInt(/(\d+)$/.exec(item.url)?.[1] ?? "1", 10) || 1;
  const inputName = `${BROWSER_TITLE_PREFIX}${i}`;

  // Resolve the scene by the UUID embedded in the item id (obs:<uuid>), falling back to label
  const uuid = item.id.startsWith("obs:") ? item.id.slice(4) : null;
  let scene = obsState.scenes.find((s) => s.sceneUuid === uuid || s.sceneName === item.label);
  if (!scene) {
    await refreshObsState();
    scene = obsState.scenes.find((s) => s.sceneUuid === uuid || s.sceneName === item.label);
  }
  if (!scene) throw new Error(`Scene "${item.label}" not found in OBS`);

  const inputUuid = await ensureObsInput(inputName, item.url, scene.sceneName);

  // Verify the scene item exists; create it manually if not
  const items = await obsClient.getSceneItemList(scene.sceneName);
  const added = items.some((si) => si.sourceName === inputName || si.inputName === inputName);
  if (!added) {
    const itemId = await obsClient.createSceneItem(scene.sceneName, inputName);
    await obsClient.setSceneItemIndex(scene.sceneName, itemId, 99999);
  }
  return inputUuid;
}

async function addVmixBrowser(item) {
  const n = parseInt(/(\d+)$/.exec(item.url)?.[1] ?? "1", 10) || 1;
  const title = `${BROWSER_TITLE_PREFIX}${n}`;
  const qs = encodeURIComponent(item.url);
  const res = await fetch(`${VMIX_URL}/?Function=AddInput&Input=Browser&Title=${encodeURIComponent(title)}&Value=${qs}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`vMix AddInput failed (${res.status})`);
  return title;
}

async function processApproval(items) {
  const results = [];
  for (const item of items) {
    try {
      if (item.kind === "obs") {
        await addObsBrowser(item);
      } else if (item.kind === "vmix") {
        await addVmixBrowser(item);
      }
      ignoredAdds.add(item.id);
      results.push({ kind: item.kind, id: item.id, ok: true });
      io.emit("browser:added", { id: item.id, ok: true });
    } catch (err) {
      results.push({ kind: item.kind, id: item.id, ok: false, error: err.message });
      io.emit("browser:added", { id: item.id, ok: false, error: err.message });
    }
  }
  refreshMissingFromScans();
  io.emit("browser:processed", results);
}

function refreshMissingFromScans() {
  // Re-scan so successfully added sources drop out, failures (still absent) stay visible
  if (obsClient?.isConnected && obsState.scenes.length) {
    scanObsNeeded(obsState.scenes);
  }
  if (vmixState.inputs.length) {
    scanVmixOnlyNeeded(vmixState.inputs);
  }
}

// ---------------------------------------------------------------------------
// Socket wiring
// ---------------------------------------------------------------------------
io.on("connection", (socket) => {
  socket.emit("state:update", relayState);
  socket.emit("vmix:state", vmixState);
  socket.emit("obs:state", obsState);
  socket.emit("browser:needed", missingBrowsers);

  socket.on("state:update", (newState) => {
    relayState = newState;
    socket.broadcast.emit("state:update", newState);
  });

  socket.on("config:update", (cfg) => {
    const prev = hubConfig;
    hubConfig = {
      broadcastMode: cfg?.broadcastMode ?? prev.broadcastMode,
      obsUrl: cfg?.obsUrl || prev.obsUrl,
      obsPassword: cfg?.obsPassword ?? prev.obsPassword,
      origin: cfg?.origin || prev.origin,
    };
    if (hubConfig.obsUrl !== prev.obsUrl || hubConfig.obsPassword !== prev.obsPassword) {
      connectObsAndSync();
    }
    if (hubConfig.origin !== prev.origin) {
      lastVmixJson = "";
      lastObsJson = "";
      refreshObsState();
      if (vmixState.connected) pollVmix();
    }
    socket.emit("config:ack", { ok: true });
  });

  socket.on("browser:approve", ({ items } = {}) => {
    if (Array.isArray(items) && items.length) processApproval(items);
  });

  socket.on("browser:dismiss", ({ items } = {}) => {
    if (!Array.isArray(items)) return;
    for (const item of items) ignoredAdds.add(item.id);
    for (const item of items) {
      if (item.kind === "obs") obsMissing = obsMissing.filter((b) => b.id !== item.id);
      else vmixMissing = vmixMissing.filter((b) => b.id !== item.id);
    }
    updateMissing("obs", obsMissing);
    updateMissing("vmix", vmixMissing);
  });

  socket.on("refresh:overlays", async (respond) => {
    let result;
    try {
      result = await refreshOverlaySources();
    } catch (err) {
      result = { ok: false, error: err.message };
    }
    if (typeof respond === "function") respond(result);
  });

  socket.on("transition:preview-select", async ({ key, kind } = {}) => {
    try {
      // Select the clicked scene/input as the "next" source in the broadcast software.
      // This must NOT touch the program/live output — only set the preview/bus target.
      if (kind === "obs") {
        if (!obsClient?.isConnected) return;
        const scene = obsState.scenes.find((s) => s.sceneUuid === key);
        if (scene) {
          try {
            await obsClient.setCurrentPreviewScene(scene.sceneName);
            refreshObsState();
          } catch {
            // Studio mode is off — nothing to preview yet; the cut happens on transition:go.
          }
        }
      } else if (kind === "vmix") {
        const input = vmixState.inputs.find((i) => i.key === key);
        if (input) {
          await vmixSetPreviewInput(input.key);
          pollVmix();
        }
      }
    } catch {}
  });

  socket.on("transition:go", async ({ key, kind } = {}) => {
    try {
      // Run the default/current transition to the selected next source
      if (kind === "obs") {
        if (!obsClient?.isConnected) return;
        const scene = obsState.scenes.find((s) => s.sceneUuid === key);
        if (!scene) return;
        const programName = obsState.programSceneName;
        const wantsSameAsProgram = programName === scene.sceneName;
        if (!wantsSameAsProgram) {
          try {
            await obsClient.setCurrentPreviewScene(scene.sceneName);
            await obsClient.triggerStudioModeTransition();
          } catch {
            await obsClient.setCurrentProgramScene(scene.sceneName);
          }
          refreshObsState();
        }
      } else if (kind === "vmix") {
        const input = vmixState.inputs.find((i) => i.key === key);
        if (input && input.number !== vmixState.activeInputNumber) {
          await vmixTransition(input.key);
          pollVmix();
        }
      }
    } catch {}
  });
});

// ---------------------------------------------------------------------------
// Startup
// ---------------------------------------------------------------------------
pollVmix();
setInterval(pollVmix, VMIX_POLL_MS);
connectObsAndSync();
setInterval(() => {
  refreshObsState();
  io.emit("obs:event", { type: "__ping__", data: {} });
}, 5000);

httpServer.listen(PORT, () => {
  console.log(`[socket] Hub running on port ${PORT}`);
});
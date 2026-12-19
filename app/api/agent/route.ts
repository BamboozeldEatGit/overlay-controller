import { store, type AppState } from "@/lib/store";
import { getObsClient, type ObsWebSocketClient } from "@/lib/obs";
import { fetchVmixState } from "@/lib/vmix";

/**
 * Agent Mode API.
 *
 * When `agentMode` is enabled in settings, an AI agent can send requests to
 * this endpoint to do everything a human can from the UI — plus every OBS
 * obs-websocket v5 capability.
 *
 * Auth: if `agentApiKey` is set, the client must send
 *   `Authorization: Bearer <agentApiKey>`
 *
 * Request body:
 *   { "command": "store:getState" | "obs:getSceneList" | "vMix:getState" | ... }
 *
 * The command string is a dot-separated path: `<domain>:<action>` where
 * domain is one of `store`, `obs`, `vmix`.
 */

export const runtime = "nodejs";

async function requireAuth(request: Request): Promise<Response | null> {
  const state = store.getState();
  const apiKey = state.agentApiKey;
  if (!apiKey) return null; // no auth required
  const auth = request.headers.get("authorization");
  if (!auth || auth !== `Bearer ${apiKey}`) {
    return Response.json({ error: "Unauthorized: invalid or missing agent API key" }, { status: 401 });
  }
  return null;
}

export async function POST(request: Request) {
  if (!store.getState().agentMode) {
    return Response.json({ error: "Agent mode is not enabled. Enable it in Settings first." }, { status: 403 });
  }

  const authErr = await requireAuth(request);
  if (authErr) return authErr;

  let body: { command?: string; [k: string]: any };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { command, ...args } = body;
  if (typeof command !== "string" || !command) {
    return Response.json({ error: "Missing 'command' field" }, { status: 400 });
  }

  const [domain, action] = command.split(":");
  try {
    switch (domain) {
      case "store": {
        const result = await handleStoreCommand(action, args);
        return Response.json({ ok: true, command, result });
      }
      case "obs": {
        const result = await handleObsCommand(action, args);
        return Response.json({ ok: true, command, result });
      }
      case "vmix": {
        const result = await handleVmixCommand(action, args);
        return Response.json({ ok: true, command, result });
      }
      default:
        return Response.json({ error: `Unknown domain '${domain}'. Use store, obs, or vmix.` }, { status: 400 });
    }
  } catch (err: any) {
    return Response.json({ ok: false, command, error: err?.message ?? String(err) }, { status: 500 });
  }
}

function handleStoreCommand(action: string, args: any): any {
  const s = store;

  switch (action) {
    case "getState":
      return s.getState();
    case "getAgentConfig":
      return s.getAgentConfig();
    case "setAgentMode":
      s.setAgentMode(!!args.enabled);
      return { agentMode: s.getAgentConfig().agentMode };
    case "setAgentApiKey":
      s.setAgentApiKey(args.key ?? "");
      return { agentApiKeySet: !!s.getAgentConfig().agentApiKey };
    case "setAgentCallbackUrl":
      s.setAgentCallbackUrl(args.url ?? null);
      return { agentCallbackUrl: s.getAgentConfig().agentCallbackUrl };
    case "togglePreview":
      s.togglePreview(args.overlayId);
      return { overlayId: args.overlayId, enabled: isPreviewEnabled(s.getState(), args.overlayId) };
    case "setPreviewOffset":
      s.setPreviewOffset(args.overlayId, args.offsetX, args.offsetY);
      return { overlayId: args.overlayId, offsetX: args.offsetX, offsetY: args.offsetY };
    case "setOverlayProp":
      s.setOverlayProp(args.overlayId, args.key, args.value);
      return { overlayId: args.overlayId, key: args.key, value: args.value };
    case "runPropAction":
      s.runPropAction(args.overlayId, args.propKey);
      return { overlayId: args.overlayId, propKey: args.propKey };
    case "setKeybind":
      s.setKeybind(args.key, args.action ?? null);
      return { key: args.key, action: args.action };
    case "setBroadcastMode":
      s.setBroadcastMode(args.mode);
      return { broadcastMode: s.getState().broadcastMode };
    case "setObsUrl":
      s.setObsUrl(args.url);
      return { obsUrl: s.getState().obsUrl };
    case "setObsPassword":
      s.setObsPassword(args.password);
      return { obsPasswordSet: !!s.getState().obsPassword };
    case "setActivePreviewTab":
      s.setActivePreviewTab(args.tabId);
      return { activePreviewTab: s.getState().activePreviewTab };
    case "setTabOverlayProp":
      s.setTabOverlayProp(args.tabId, args.overlayId, args.key, args.value);
      return { tabId: args.tabId, overlayId: args.overlayId, key: args.key, value: args.value };
    case "setTabOverlayEnabled":
      s.setTabOverlayEnabled(args.tabId, args.overlayId, args.enabled);
      return { tabId: args.tabId, overlayId: args.overlayId, enabled: args.enabled };
    case "setTabOverlayOffset":
      s.setTabOverlayOffset(args.tabId, args.overlayId, args.offsetX, args.offsetY);
      return { tabId: args.tabId, overlayId: args.overlayId, offsetX: args.offsetX, offsetY: args.offsetY };
    case "setTabNextSourceKey":
      s.setTabNextSourceKey(args.tabId, args.key ?? null);
      return { tabId: args.tabId, nextSourceKey: args.key };
    case "transitionTabToLive":
      s.transitionTabToLive(args.tabId, args.source ?? "manual", args.disableAnimation ?? false);
      return { tabId: args.tabId, source: args.source ?? "manual" };
    case "transitionToLive":
      s.transitionToLive(args.source ?? "manual", args.disableAnimation ?? false);
      return { source: args.source ?? "manual" };
    case "setNextSourceKey":
      s.setNextSourceKey(args.key ?? null);
      return { nextSourceKey: args.key };
    case "setInputOverlayConfig":
      s.setInputOverlayConfig(args.inputKey, args.config ?? null);
      return { inputKey: args.inputKey };
    case "applyInputOverlayConfig":
      s.applyInputOverlayConfig(args.inputKey);
      return { inputKey: args.inputKey };
    case "previewInputOverlayConfig":
      s.previewTabInputOverlayConfig(args.tabId ?? "green", args.inputKey);
      return { tabId: args.tabId ?? "green", inputKey: args.inputKey };
    case "applyTabInputOverlayConfig":
      s.applyTabInputOverlayConfig(args.tabId ?? "green", args.inputKey);
      return { tabId: args.tabId ?? "green", inputKey: args.inputKey };
    default:
      throw new Error(`Unknown store action '${action}'`);
  }
}

async function handleObsCommand(action: string, args: any): Promise<any> {
  const client = getObsClient();
  if (!client || !client.isConnected) {
    throw new Error("OBS WebSocket client is not connected");
  }
  // Any action not explicitly handled below is passed straight through to
  // the generic sendRequest, exposing EVERY obs-websocket v5 capability.
  const explicit: Record<string, (c: ObsWebSocketClient, a: any) => Promise<any>> = {
    getVersion: (c) => c.getVersion(),
    getStats: (c) => c.getStats(),
    getSceneList: (c) => c.getSceneList(),
    getCurrentProgramScene: (c) => c.getCurrentProgramScene(),
    getCurrentPreviewScene: (c) => c.getCurrentPreviewScene(),
    setCurrentProgramScene: (c) => c.setCurrentProgramScene(args.sceneUuid, args.sceneName),
    setCurrentPreviewScene: (c) => c.setCurrentPreviewScene(args.sceneName),
    createScene: (c) => c.createScene(args.sceneName),
    removeScene: (c) => c.removeScene(args.sceneName),
    setSceneName: (c) => c.setSceneName(args.sceneName, args.newSceneName),
    getSceneItemList: (c) => c.getSceneItemList(args.sceneName),
    getSceneItemId: (c) => c.getSceneItemId(args.sceneName, args.sourceName),
    createSceneItem: (c) => c.createSceneItem(args.sceneName, args.sourceName),
    removeSceneItem: (c) => c.removeSceneItem(args.sceneName, args.sceneItemId),
    setSceneItemEnabled: (c) => c.setSceneItemEnabled(args.sceneName, args.sceneItemId, args.sceneItemEnabled),
    setSceneItemTransform: (c) => c.setSceneItemTransform(args.sceneName, args.sceneItemId, args.transform),
    getSceneItemTransform: (c) => c.getSceneItemTransform(args.sceneName, args.sceneItemId),
    setSceneItemIndex: (c) => c.setSceneItemIndex(args.sceneName, args.sceneItemId, args.sceneItemIndex),
    getInputList: (c) => c.getInputList(args.sceneName),
    getInputSettings: (c) => c.getInputSettings(args.inputUuid, args.inputName),
    setInputSettings: (c) => c.setInputSettings(args.inputUuid, args.inputSettings, args.overlay),
    createInput: (c) => c.createInput(args.inputName, args.inputKind, args.inputSettings, args.sceneName),
    removeInput: (c) => c.removeInput(args.inputUuid),
    getInputDefaultSettings: (c) => c.getInputDefaultSettings(args.inputKind),
    setInputMute: (c) => c.setInputMute(args.inputUuid, args.inputMute),
    toggleInputMute: (c) => c.toggleInputMute(args.inputUuid),
    setInputVolume: (c) => c.setInputVolume(args.inputUuid, args.inputVolume),
    setInputAudioMonitorType: (c) => c.setInputAudioMonitorType(args.inputUuid, args.monitorType),
    setInputShowName: (c) => c.setInputShowName(args.inputUuid, args.inputShowName),
    setInputVisibility: (c) => c.setInputVisibility(args.sceneName, args.sceneItemId, args.inputVisible),
    restartInput: (c) => c.restartInput(args.inputUuid),
    refreshBrowserInput: (c) => c.refreshBrowserInput(args.inputUuid),
    pressInputPropertiesButton: (c) => c.pressInputPropertiesButton(args.inputUuid, args.propertyName),
    getSceneTransitionList: (c) => c.getSceneTransitionList(),
    getCurrentSceneTransition: (c) => c.getCurrentSceneTransition(),
    setCurrentSceneTransition: (c) => c.setCurrentSceneTransition(args.transitionName),
    setCurrentSceneTransitionDuration: (c) => c.setCurrentSceneTransitionDuration(args.transitionDuration),
    triggerStudioModeTransition: (c) => c.triggerStudioModeTransition(),
    getOutputList: (c) => c.getOutputList(),
    getOutputStatus: (c) => c.getOutputStatus(args.outputName),
    startOutput: (c) => c.startOutput(args.outputName),
    stopOutput: (c) => c.stopOutput(args.outputName),
    getRecordStatus: (c) => c.getRecordStatus(),
    startRecord: (c) => c.startRecord(),
    stopRecord: (c) => c.stopRecord(),
    pauseRecord: (c) => c.pauseRecord(),
    resumeRecord: (c) => c.resumeRecord(),
    getStreamStatus: (c) => c.getStreamStatus(),
    startStream: (c) => c.startStream(),
    stopStream: (c) => c.stopStream(),
    getReplayBufferStatus: (c) => c.getReplayBufferStatus(),
    startReplayBuffer: (c) => c.startReplayBuffer(),
    stopReplayBuffer: (c) => c.stopReplayBuffer(),
    saveReplayBuffer: (c) => c.saveReplayBuffer(),
    getMediaInputActionStatus: (c) => c.getMediaInputActionStatus(args.inputUuid),
    triggerMediaInputAction: (c) => c.triggerMediaInputAction(args.inputUuid, args.mediaAction),
    getSourceFilterList: (c) => c.getSourceFilterList(args.sourceName),
    createSourceFilter: (c) => c.createSourceFilter(args.sourceName, args.filterName, args.filterKind, args.filterSettings),
    removeSourceFilter: (c) => c.removeSourceFilter(args.sourceName, args.filterName),
    setSourceFilterSettings: (c) => c.setSourceFilterSettings(args.sourceName, args.filterName, args.filterSettings),
    setSourceFilterIndex: (c) => c.setSourceFilterIndex(args.sourceName, args.filterName, args.filterIndex),
    setSceneItemBlendMode: (c) => c.setSceneItemBlendMode(args.sceneName, args.sceneItemId, args.blendMode),
    getSceneItemBlendMode: (c) => c.sendRequest("GetSceneItemBlendMode", { sceneName: args.sceneName, sceneItemId: args.sceneItemId }),
    // Generic passthrough for anything else:
    request: (c) => c.sendRequest(args.requestType, args.requestData),
  };

  const handler = explicit[action];
  if (handler) return handler(client, args);
  // Unknown action -> passthrough to raw obs-websocket request
  return client.sendRequest(action, args);
}

async function handleVmixCommand(action: string, args: any): Promise<any> {
  switch (action) {
    case "getState": {
      const state = await fetchVmixState();
      return state;
    }
    default: {
      // Generic passthrough to the vMix HTTP API
      const VMIX_URL = process.env.VMIX_URL || "http://127.0.0.1:8088/api";
      const qs = new URLSearchParams(args as Record<string, string>).toString();
      const res = await fetch(`${VMIX_URL}/?${qs}`, { cache: "no-store" });
      const text = await res.text();
      return { status: res.status, body: text };
    }
  }
}

function isPreviewEnabled(s: ReturnType<typeof store.getState>, overlayId: string): boolean {
  const found = s.preview.find((o) => o.id === overlayId);
  return !!found?.enabled;
}

export async function GET() {
  if (!store.getState().agentMode) {
    return Response.json({ agentMode: false, message: "Agent mode is disabled" }, { status: 403 });
  }
  const authErr = await requireAuth(new Request("http://localhost/", { headers: { authorization: "" } }));
  // For GET we just return config/status, no auth needed beyond agentMode
  return Response.json({
    agentMode: store.getState().agentMode,
    agentApiKeySet: !!store.getState().agentApiKey,
    agentCallbackUrl: store.getState().agentCallbackUrl,
    broadcastMode: store.getState().broadcastMode,
    obsUrl: store.getState().obsUrl,
    obsConnected: store.getState().obsConnected,
  });
}

# Agent Mode

Agent Mode lets an AI agent send requests to the hub (socket-server.mjs on port 3002)
to do **everything a human can from the UI** — plus every OBS obs-websocket v5
capability. The hub owns all agent state; the Next.js app is just a thin proxy.

## Architecture

```
Agent (your code)
      │ HTTPS POST /api/agent  (Next.js proxy)
      ▼
Hub (socket-server.mjs, port 3002)
      ├─ Auth (AGENT_API_KEY / AGENT_ADMIN_KEY)
      ├─ Rate limiting + idempotency + freeze kill switch
      ├─ State ops → relayState → socket.io state:update → browsers
      ├─ OBS obs-websocket v5 (full API surface)
      └─ Events → Socket.io /agent namespace + AGENT_CALLBACK_URL webhook
```

## Setup

1. Copy `.env.example` to `.env` (hub).
2. Set `AGENT_API_KEY` — **required**. If unset, Agent Mode returns 403 on all routes.
3. Optionally set `AGENT_ADMIN_KEY` for admin-only commands. The admin key also works as
   an agent key (any command).
4. Optionally set `AGENT_ALLOWED_SCENES` to restrict `obs.scene` to specific scene names.
5. Optionally set `AGENT_CALLBACK_URL` to receive webhook events.
6. Optionally set `AGENT_LIVE_PATCH_ALLOW` as JSON `{"overlayId":["propKey"]}` to allow
   live.patch on specific overlay props.
7. Set `OBS_URL` and `OBS_PASSWORD` for the hub's OBS WebSocket connection.
8. Start the hub: `npm run socket` (or `npm run dev` which starts both).
9. Start Next.js: `npm run dev` (port 3001).

## Authentication

Every agent HTTP request must include:

```
Authorization: Bearer <AGENT_API_KEY or AGENT_ADMIN_KEY>
```

Socket.io `/agent` namespace connections must include `token` in handshake auth:

```
io("http://localhost:3002/agent", { auth: { token: "AGENT_API_KEY" } })
```

If `AGENT_API_KEY` is not set in the hub env, all agent routes return `403`.

Admin commands (`obs.startStream`, `obs.stopStream`, `obs.startRecord`, `obs.stopRecord`,
`obs.request`, `hub:set-callback-url`, `agent:freeze`, `agent:set-enabled`) require the
`AGENT_ADMIN_KEY`. The admin key also works as a regular agent key.

## Endpoints

### GET /api/agent → GET /agent/status (hub)

Returns agent mode status:

```json
{
  "agentMode": true,
  "agentApiKeySet": true,
  "agentCallbackUrl": null,
  "obsConnected": true,
  "frozen": false
}
```

### POST /api/agent → POST /agent/command (hub)

Body:
```json
{
  "command": "tab.go",
  "args": { "tab": "green" },
  "idempotencyKey": "optional-unique-key"
}
```

Response:
```json
{
  "ok": true,
  "command": "tab.go",
  "tab": "green",
  "overlays": ["Score Board", "Game Timer"]
}
```

## Agent Commands

| Command | Args | Description | Admin? |
|---------|------|-------------|--------|
| `overlays.list` | — | Returns overlay schema (id, name, props, animation times) | No |
| `state.get` | — | Returns live state, preview tabs, enabled overlays | No |
| `tab.stage` | `{ tab, overlayId, props?, enabled? }` | Stage an overlay in a preview tab | No |
| `tab.clear` | `{ tab }` | Disable all overlays in a tab | No |
| `tab.go` | `{ tab, animate? }` | Transition a tab to live (respects animation times) | No |
| `live.patch` | `{ overlayId, props }` | Change props of a live overlay (no transition) | No |
| `live.hide` | `{ overlayId }` | Play leave animation and remove from live | No |
| `obs.scene` | `{ name }` | Switch OBS program scene (allowed scenes only) | No |
| `obs.startStream` | — | Start OBS stream | **Yes** |
| `obs.stopStream` | — | Stop OBS stream | **Yes** |
| `obs.startRecord` | — | Start OBS recording | **Yes** |
| `obs.stopRecord` | — | Stop OBS recording | **Yes** |
| `obs.request` | `{ requestType, requestData? }` | Raw obs-websocket v5 passthrough | **Yes** |
| `hub:set-callback-url` | `{ url }` | Set the webhook callback URL | No |

### Tab convention

- **green** — normal show / main content
- **red** — alerts / breaking news / emergencies
- **yellow** — secondary segments
- **blue** — replays
- **purple** — graphics / lower thirds

## Events back to agents

### Socket.io `/agent` namespace

Connect to `http://localhost:3002/agent`. Events:

| Event | Data |
|-------|------|
| `agent:status` | `{ agentMode, agentApiKeySet, agentCallbackUrl, obsConnected, frozen }` |
| `agent:frozen` | `{ frozen: boolean }` |
| `agent.command` | `{ command, args, result, ok }` |
| `agent.event` | `{ type: "overlay.entered" \| "overlay.left" \| "transition.done", ... }` |

### Webhook (`AGENT_CALLBACK_URL`)

The hub POSTs JSON to this URL for:
- `transition.done` — tab.go animations complete
- `overlay.entered` — an overlay's enter animation finished
- `overlay.left` — an overlay's leave animation finished
- `obs.connected` / `obs.disconnected` — OBS WebSocket state
- `agent.command` — every command with its result

## Guards

### Rate limiting
- **10 commands per second** overall → 429 with `retryAfterMs`
- **1 `tab.go` per 2 seconds** per hub → 429 with `retryAfterMs`

### Idempotency
Pass an `idempotencyKey` in the request body. The hub remembers the last 500 keys
for 10 minutes and returns the cached result on repeats.

### Audit log
Every command is appended as JSON lines to `logs/agent.log`:
```json
{"time":"2026-12-18T...","command":"tab.go","args":{...},"result":{...},"ok":true}
```

### Freeze kill switch
A **Freeze** toggle on the Controls page (big red button) sets `agentFrozen` in the hub.
When frozen, all agent write commands return `423` until unfrozen.

### OBS scene allowlist
`obs.scene` only works on scene names listed in `AGENT_ALLOWED_SCENES` (comma-separated).
If empty, all scenes are allowed.

## Example curl commands

```bash
KEY=your_agent_api_key

# Check status
curl -H "Authorization: Bearer $KEY" http://localhost:3001/api/agent

# List overlays
curl -H "Authorization: Bearer $KEY" -X POST http://localhost:3001/api/agent \
  -d '{"command":"overlays.list"}'

# Stage Score Board in green tab
curl -H "Authorization: Bearer $KEY" -X POST http://localhost:3001/api/agent \
  -d '{"command":"tab.stage","args":{"tab":"green","overlayId":"Score Board","enabled":true}}'

# Transition green tab to live
curl -H "Authorization: Bearer $KEY" -X POST http://localhost:3001/api/agent \
  -d '{"command":"tab.go","args":{"tab":"green"}}'

# Patch live score
curl -H "Authorization: Bearer $KEY" -X POST http://localhost:3001/api/agent \
  -d '{"command":"live.patch","args":{"overlayId":"Score Board","props":{"homeScore":3}}}'

# Switch OBS scene
curl -H "Authorization: Bearer $KEY" -X POST http://localhost:3001/api/agent \
  -d '{"command":"obs.scene","args":{"name":"Main"}}'

# Admin: start stream (needs AGENT_ADMIN_KEY matching the bearer token)
curl -H "Authorization: Bearer $ADMIN_KEY" -X POST http://localhost:3001/api/agent \
  -d '{"command":"obs.startStream"}'
```

## Files

| File | Purpose |
|------|---------|
| `socket-server.mjs` | Hub — owns agent state, auth, rate limiting, audit log, OBS client, HTTP routes |
| `lib/state-ops.ts` / `lib/state-ops.js` | Pure state transformations shared by store and hub |
| `lib/store.ts` | Browser store — delegates to state-ops, sends `agent:set-enabled` socket event |
| `app/api/agent/route.ts` | Thin proxy → hub |
| `app/api/overlays/schema/route.ts` | Overlay schema for validation and animation timing |
| `app/settings/page.tsx` | Agent Mode toggle + callback URL + status polling |
| `app/controls/page.tsx` | Freeze kill-switch button |
| `.env.example` | Required environment variables |
| `logs/agent.log` | Audit log (gitignored) |

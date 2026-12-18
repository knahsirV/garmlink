// Garmlink over MCP, signed in as its own OAuth client.
//
// The server's /mcp endpoint is the same one claude.ai's connector uses: GitHub
// OAuth through FastMCP's OAuthProxy, then the account-ID allowlist. This script
// registers itself as a client once (dynamic client registration), signs in in
// a browser sheet with PKCE, and keeps the tokens in this script's Keychain,
// which only this script (its app side and its widget) can read.
//
// Only get_today is ever called. Nothing here writes to Garmin or the plan.

import { Script } from "scripting"

export const SERVER = "https://garmlink-moz6szqd6q-uc.a.run.app"

const KEY = "garmlink.oauth" // Keychain: client registration, endpoints and tokens
const CACHE = "garmlink.today" // Storage: the last good get_today, for when the server is slow

type Auth = {
  clientId: string
  clientSecret: string
  tokenUrl: string
  resource: string
  access: string
  refresh: string
  expiresAt: number // ms
}

export type Cached = { at: number; today: any }

export class SignedOut extends Error {}

// ---------------------------------------------------------------------------
// storage

function loadAuth(): Auth | null {
  const raw = Keychain.get(KEY)
  if (!raw) return null
  try { return JSON.parse(raw) } catch { return null }
}

function saveAuth(auth: Auth) {
  // first_unlock_this_device: readable by the widget while the phone is locked,
  // never synced off this device.
  Keychain.set(KEY, JSON.stringify(auth), { accessibility: "first_unlock_this_device" })
}

export function isSignedIn() {
  return loadAuth() !== null
}

export function signOut() {
  Keychain.remove(KEY)
  Storage.remove(CACHE)
}

export function readCache(): Cached | null {
  return Storage.get<Cached>(CACHE)
}

function writeCache(today: any) {
  Storage.set(CACHE, { at: Date.now(), today })
}

// ---------------------------------------------------------------------------
// sign-in (app only: OAuth2.authorize opens a browser sheet)

async function getJSON(url: string) {
  const res = await fetch(url, { timeout: 30 })
  if (!res.ok) throw new Error(`${url} answered ${res.status}`)
  return res.json()
}

function base64url(bytes: Uint8Array) {
  return Buffer.from(bytes).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

function randomString(n = 32) {
  return base64url(crypto.getRandomValues(new Uint8Array(n)))
}

async function pkce() {
  const verifier = randomString(48)
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))
  return { verifier, challenge: base64url(new Uint8Array(digest)) }
}

export async function signIn() {
  // Where to sign in, from the server itself (RFC 9728, then RFC 8414).
  const pr = await getJSON(`${SERVER}/.well-known/oauth-protected-resource/mcp`)
  const issuer = (pr.authorization_servers && pr.authorization_servers[0]) || SERVER
  const meta = await getJSON(`${String(issuer).replace(/\/$/, "")}/.well-known/oauth-authorization-server`)
  const scope = (pr.scopes_supported || meta.scopes_supported || ["user"]).join(" ")

  const callbackURL = Script.createOAuthCallbackURLScheme(Script.name)

  // Register this script as a client. Done on every sign-in: a registration is
  // cheap, and it means a server whose client store was reset still works.
  const reg = await fetch(meta.registration_endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_name: "Training today widget",
      redirect_uris: [callbackURL],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "client_secret_post",
      scope,
    }),
    timeout: 30,
  })
  if (!reg.ok) throw new Error(`Registering with Garmlink failed (${reg.status}): ${await reg.text()}`)
  const client = await reg.json()

  const { verifier, challenge } = await pkce()
  const oauth = new OAuth2({
    consumerKey: client.client_id,
    consumerSecret: client.client_secret ?? "",
    authorizeUrl: meta.authorization_endpoint,
    accessTokenUrl: meta.token_endpoint,
    responseType: "code",
  })
  const cred = await oauth.authorize({
    callbackURL,
    scope,
    state: randomString(16),
    codeVerifier: verifier,
    codeChallenge: challenge,
    codeChallengeMethod: "S256",
    parameters: { resource: pr.resource },
  })

  saveAuth({
    clientId: client.client_id,
    clientSecret: client.client_secret ?? "",
    tokenUrl: meta.token_endpoint,
    resource: pr.resource,
    access: cred.oauthToken,
    refresh: cred.oauthRefreshToken,
    expiresAt: cred.oauthTokenExpiresAt ?? Date.now() + 55 * 60 * 1000,
  })
}

// ---------------------------------------------------------------------------
// tokens (app and widget)

async function refresh(auth: Auth): Promise<Auth> {
  if (!auth.refresh) throw new SignedOut("No refresh token")
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: auth.refresh,
    client_id: auth.clientId,
    client_secret: auth.clientSecret,
    resource: auth.resource,
  }).toString()
  const res = await fetch(auth.tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body,
    timeout: 20,
  })
  if (res.status === 400 || res.status === 401) throw new SignedOut(`Refresh refused (${res.status})`)
  if (!res.ok) throw new Error(`Refresh failed (${res.status})`)
  const tok = await res.json()
  const next: Auth = {
    ...auth,
    access: tok.access_token,
    refresh: tok.refresh_token ?? auth.refresh, // the proxy rotates it: keep the new one
    expiresAt: Date.now() + (tok.expires_in ?? 3600) * 1000,
  }
  saveAuth(next)
  return next
}

async function accessToken(force = false): Promise<string> {
  let auth = loadAuth()
  if (!auth) throw new SignedOut("Not signed in")
  if (force || auth.expiresAt - 60_000 < Date.now()) auth = await refresh(auth)
  return auth.access
}

// ---------------------------------------------------------------------------
// MCP over streamable HTTP: initialize, initialized, tools/call

const PROTOCOL = "2025-06-18"

async function rpc(token: string, session: string | null, body: object, timeout: number) {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
    "MCP-Protocol-Version": PROTOCOL,
  }
  if (session) headers["Mcp-Session-Id"] = session
  return fetch(`${SERVER}/mcp`, { method: "POST", headers, body: JSON.stringify(body), timeout })
}

/** The JSON-RPC message with this id, from a JSON or an SSE response body. */
async function message(res: Response, id: number) {
  const type = res.headers.get("content-type") || ""
  const text = await res.text()
  if (type.includes("text/event-stream")) {
    for (const line of text.split(/\r?\n/)) {
      if (!line.startsWith("data:")) continue
      try {
        const msg = JSON.parse(line.slice(5).trim())
        if (msg.id === id) return msg
      } catch { /* a keep-alive or a partial line */ }
    }
    throw new Error("No answer in the event stream")
  }
  return JSON.parse(text)
}

async function callToolOnce(token: string, name: string, args: object, timeout: number) {
  const init = await rpc(token, null, {
    jsonrpc: "2.0", id: 1, method: "initialize",
    params: { protocolVersion: PROTOCOL, capabilities: {}, clientInfo: { name: "training-today-widget", version: "1.0.0" } },
  }, timeout)
  if (init.status === 401) throw new SignedOut("401")
  if (!init.ok) throw new Error(`Garmlink answered ${init.status}`)
  const session = init.headers.get("mcp-session-id")
  await message(init, 1)

  await rpc(token, session, { jsonrpc: "2.0", method: "notifications/initialized" }, timeout)

  const res = await rpc(token, session, {
    jsonrpc: "2.0", id: 2, method: "tools/call", params: { name, arguments: args },
  }, timeout)
  if (res.status === 401) throw new SignedOut("401")
  if (!res.ok) throw new Error(`Garmlink answered ${res.status}`)
  const msg = await message(res, 2)

  if (session) {
    // Let the server drop the session now rather than at its idle timeout.
    fetch(`${SERVER}/mcp`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}`, "Mcp-Session-Id": session, "MCP-Protocol-Version": PROTOCOL },
      timeout: 5,
    }).catch(() => {})
  }

  if (msg.error) throw new Error(msg.error.message || "Garmlink error")
  const result = msg.result
  if (result.isError) throw new Error(result.content?.[0]?.text || "Garmlink tool error")
  if (result.structuredContent) return result.structuredContent.result ?? result.structuredContent
  return JSON.parse(result.content?.[0]?.text ?? "null")
}

async function callTool(name: string, args: object = {}, timeout = 25) {
  try {
    return await callToolOnce(await accessToken(), name, args, timeout)
  } catch (e) {
    if (!(e instanceof SignedOut) || e.message !== "401") throw e
    // The access token was refused before its time: renew once and try again.
    return callToolOnce(await accessToken(true), name, args, timeout)
  }
}

/** Today from Garmlink, cached on success. Pass the local date so a phone in
 *  another time zone than the server gets its own today. */
export async function fetchToday(timeout = 25) {
  const d = new Date()
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
  const today = await callTool("get_today", { date_str: date }, timeout)
  if (today && today.error) throw new Error(today.error)
  writeCache(today)
  return today
}

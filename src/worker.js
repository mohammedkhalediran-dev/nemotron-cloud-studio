const encoder = new TextEncoder();
const COOKIE = "ncs_session";
const SESSION_SECONDS = 7 * 24 * 60 * 60;

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers }
  });
}
function b64url(bytes) {
  let s = ""; for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function fromB64url(s) {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(s + "=".repeat((4 - s.length % 4) % 4)), c => c.charCodeAt(0));
}
async function hmac(value, secret) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, encoder.encode(value)));
}
function cookieValue(request, name) {
  const raw = request.headers.get("Cookie") || "";
  const pair = raw.split(";").map(x => x.trim()).find(x => x.startsWith(name + "="));
  return pair ? pair.slice(name.length + 1) : "";
}
async function validSession(request, env) {
  if (!env.SESSION_SECRET) return false;
  const token = cookieValue(request, COOKIE);
  const [payload, sig, extra] = token.split(".");
  if (!payload || !sig || extra) return false;
  try {
    const expected = await hmac(payload, env.SESSION_SECRET);
    if (sig.length !== expected.length) return false;
    let diff = 0; for (let i = 0; i < sig.length; i++) diff |= sig.charCodeAt(i) ^ expected.charCodeAt(i);
    if (diff) return false;
    const data = JSON.parse(new TextDecoder().decode(fromB64url(payload)));
    return data.exp > Date.now() && data.v === 1;
  } catch { return false; }
}
function secureCookie(value, maxAge) {
  return `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}
function sameOrigin(request) {
  const origin = request.headers.get("Origin");
  if (!origin) return request.method === "GET" || request.method === "HEAD";
  try { return new URL(origin).host === new URL(request.url).host; } catch { return false; }
}
async function handleApi(request, env) {
  const url = new URL(request.url);
  if (request.method === "GET" && url.pathname === "/api/health") {
    return json({ ok: true, app: "Nemotron Cloud Studio", model: env.NVIDIA_MODEL || "nvidia/nemotron-3-ultra-550b-a55b", authenticated: await validSession(request, env), provider: "NVIDIA API" });
  }
  if (!sameOrigin(request)) return json({ error: "Origin rejected" }, 403);
  if (request.method === "POST" && url.pathname === "/api/login") {
    if (!env.APP_PASSWORD || !env.SESSION_SECRET) return json({ error: "Server authentication secrets are not configured." }, 503);
    let body; try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
    const supplied = String(body.password || "");
    if (supplied.length > 256 || supplied !== env.APP_PASSWORD) return json({ error: "Incorrect password" }, 401);
    const payload = b64url(encoder.encode(JSON.stringify({ v: 1, exp: Date.now() + SESSION_SECONDS * 1000 })));
    const token = payload + "." + await hmac(payload, env.SESSION_SECRET);
    return json({ ok: true }, 200, { "set-cookie": secureCookie(token, SESSION_SECONDS) });
  }
  if (request.method === "POST" && url.pathname === "/api/logout") {
    return json({ ok: true }, 200, { "set-cookie": secureCookie("", 0) });
  }
  if (request.method === "POST" && url.pathname === "/api/chat") {
    if (!(await validSession(request, env))) return json({ error: "Please sign in first." }, 401);
    if (!env.NVIDIA_API_KEY) return json({ error: "NVIDIA_API_KEY is not configured on the server." }, 503);
    let body; try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
    const messages = Array.isArray(body.messages) ? body.messages : [];
    if (!messages.length || messages.length > 40) return json({ error: "Send between 1 and 40 messages." }, 400);
    const maxChars = Math.min(Number(env.MAX_INPUT_CHARS) || 24000, 50000);
    let total = 0;
    const safeMessages = [];
    for (const m of messages) {
      if (!m || !["user", "assistant"].includes(m.role) || typeof m.content !== "string") return json({ error: "Invalid message format." }, 400);
      total += m.content.length;
      if (m.content.length > maxChars || total > maxChars) return json({ error: "Conversation is too long. Shorten the prompt." }, 413);
      safeMessages.push({ role: m.role, content: m.content });
    }
    const model = env.NVIDIA_MODEL || "nvidia/nemotron-3-ultra-550b-a55b";
    let upstream;
    try {
      upstream = await fetch((env.NVIDIA_BASE_URL || "https://integrate.api.nvidia.com/v1") + "/chat/completions", {
        method: "POST",
        headers: { "Authorization": "Bearer " + env.NVIDIA_API_KEY, "Content-Type": "application/json", "Accept": "text/event-stream" },
        body: JSON.stringify({ model, messages: safeMessages, temperature: 0.6, top_p: 0.95, max_tokens: 4096, stream: true })
      });
    } catch {
      return json({ error: "Could not reach NVIDIA API. Try again shortly." }, 502);
    }
    if (!upstream.ok) {
      const detail = await upstream.text().catch(() => "");
      return json({ error: "NVIDIA API returned HTTP " + upstream.status + ".", provider_detail: detail.slice(0, 1200) }, upstream.status >= 500 ? 502 : upstream.status);
    }
    return new Response(upstream.body, { status: 200, headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache, no-transform", "x-accel-buffering": "no" } });
  }
  return json({ error: "Not found" }, 404);
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) return handleApi(request, env);
    return env.ASSETS.fetch(request);
  }
};
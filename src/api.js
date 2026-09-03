import { getApiKey, getApiUrl } from "./config.js";

/**
 * Client HTTP de l'API TubeTube v1.
 *
 * Toutes les erreurs remontent en `ApiError` avec le `code` renvoyé par le
 * serveur : les commandes peuvent réagir finement (crédits insuffisants,
 * clé invalide) sans analyser des messages en anglais.
 */

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export class NotLoggedIn extends Error {
  constructor() {
    super("Not logged in. Run `tubetube login` first, or set TUBETUBE_API_KEY.");
    this.name = "NotLoggedIn";
  }
}

const USER_AGENT = "tubetube-cli/1.0.0";

export async function request(path, { method = "GET", body, key, timeoutMs = 60_000 } = {}) {
  const apiKey = key ?? getApiKey();
  if (!apiKey) throw new NotLoggedIn();

  // Sans ce timeout, un réseau qui avale les paquets fige le CLI sans fin —
  // le cas le plus courant étant un proxy d'entreprise.
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(`${getApiUrl()}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "User-Agent": USER_AGENT,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: ac.signal,
    });
  } catch (e) {
    if (e?.name === "AbortError") throw new ApiError(0, "timeout", `Request timed out (${path}).`);
    throw new ApiError(0, "network_error", `Cannot reach ${getApiUrl()} — check your connection.`);
  } finally {
    clearTimeout(timer);
  }

  const text = await res.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    // Réponse non JSON : page d'erreur d'un proxy, maintenance…
    throw new ApiError(res.status, "bad_response", `Unexpected response from the server (HTTP ${res.status}).`);
  }

  if (!res.ok) {
    const err = payload?.error ?? {};
    throw new ApiError(
      res.status,
      err.code ?? "http_error",
      err.message ?? `Request failed (HTTP ${res.status}).`,
      err
    );
  }
  return payload;
}

export const api = {
  me: (key) => request("/api/v1/me", { key }),
  options: () => request("/api/v1/options"),
  listVideos: (params = {}) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v != null && v !== "") qs.set(k, String(v));
    const q = qs.toString();
    return request(`/api/v1/videos${q ? `?${q}` : ""}`);
  },
  getVideo: (id) => request(`/api/v1/videos/${encodeURIComponent(id)}`),
  createVideo: (payload) => request("/api/v1/videos", { method: "POST", body: payload }),
  deleteVideo: (id) => request(`/api/v1/videos/${encodeURIComponent(id)}`, { method: "DELETE" }),
  downloads: (id, asset = "video") =>
    request(`/api/v1/videos/${encodeURIComponent(id)}/download?asset=${encodeURIComponent(asset)}`),
  quote: (params) => request("/api/v1/quote", { method: "POST", body: { params } }),
};

/*
 * AEMA PRIVATE BOT API
 * Shared crypto and stock research API.
 * Uses the same-origin /api proxy and the existing Supabase session.
 * No separate bot password. Stock execution remains manual.
 */
import { supabase } from "../../auth/supabaseClient.js";

const BASE = "/api/crypto/bot";

async function req(path, options = {}) {
  const { headers: additionalHeaders = {}, ...requestOptions } = options;
  const normalizedPath = String(path || "").startsWith("/")
    ? String(path)
    : `/${path}`;

  // getSession reads the existing Supabase session; it does not authenticate
  // the user on the server. The backend must verify this bearer token.
  let accessToken = null;
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) console.warn("[AEMA API] Supabase session error:", error.message);
    accessToken = data?.session?.access_token || null;
  } catch (error) {
    console.warn("[AEMA API] Could not retrieve Supabase session:", error?.message || error);
  }

  const headers = {
    ...(requestOptions.body != null ? { "Content-Type": "application/json" } : {}),
    ...additionalHeaders,
  };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  const response = await fetch(`${BASE}${normalizedPath}`, {
    ...requestOptions,
    method: requestOptions.method || "GET",
    credentials: "include",
    headers,
    cache: "no-store",
  });

  let body = null;
  try { body = await response.json(); } catch { /* non-JSON response */ }

  if (!response.ok) {
    const code = body?.error || body?.message || `HTTP_${response.status}`;
    const error = new Error(code);
    error.status = response.status;
    error.code = body?.error || `HTTP_${response.status}`;
    error.body = body;
    throw error;
  }
  return body;
}

const post = (path, payload) => req(path, { method: "POST", body: JSON.stringify(payload) });

// Generic V2 API helpers
export const botV2Post = (path, payload = {}) => post(path, payload);
export const botV2Get = (path) => req(path);

// Auth status (existing website session; no second bot password)
export const getBotAuthStatus = () => req("/auth/status");

// Crypto market research
export const searchBotMarket = (options = {}) => post("/market/search", { options });

// Stock market research
export const searchBotStockMarket = (options = {}) => post("/stock/research", options);
export const discoverBotStockMarket = (options = {}) => post("/stock/discover", options);
export const getBotStockSetups = () => req("/stock/setups");
export const searchBotStockDualMarket = (options = {}) => post("/stock/dual-search", options);

// Position scenario
export const calculateSetupScenario = (setupId, { capitalUsd, leverage, feeRatePercent } = {}) =>
  post(`/setups/${encodeURIComponent(setupId)}/scenario`, { capitalUsd, leverage, feeRatePercent });

// Monitor trade
export const monitorSetup = (setupId, { capitalUsd, leverage, feeRatePercent } = {}) => {
  if (!setupId) throw new Error("SETUP_ID_REQUIRED");
  return post(`/setups/${encodeURIComponent(setupId)}/monitor`, { capitalUsd, leverage, feeRatePercent });
};

// Monitoring history
export const getBotMonitors = () => req("/monitoring");
export const getBotMonitor = (id) => req(`/monitoring/${encodeURIComponent(id)}`);
export const refreshBotMonitor = (id, options = {}) =>
  post(`/monitoring/${encodeURIComponent(id)}/refresh`, { options });

// Manual trade history
export const getBotManualHistory = () => req("/manual-history");
export const saveBotManualResult = (monitorId, data) =>
  post(`/manual-history/${encodeURIComponent(monitorId)}/result`, data);

// Dashboard and trade history
export const getBotDashboard = () => req("/dashboard");
export const getBotHistory = () => req("/history");
export const getTradeExplanation = (id) => req(`/positions/${encodeURIComponent(id)}/explanation`);

// Account controls (server must independently authorize these operations)
export const setBotAllocation = (allocationUsd) => req("/controls/allocation", {
  method: "PUT", body: JSON.stringify({ allocationUsd: Number(allocationUsd) }),
});
export const pauseBot = () => req("/controls/pause", { method: "POST" });
export const resumeBot = () => req("/controls/resume", { method: "POST" });
export const closeBotPosition = (id) => req(`/positions/${encodeURIComponent(id)}/close`, { method: "POST" });
export const emergencyStopBot = () => req("/controls/emergency-stop", { method: "POST" });

// V2 crypto analysis and refinement
export const analyzeBotV2 = (symbol) => post("/v2/analyze", { market: "crypto", symbol });
export const refineBotV2Entry = (setupId) => post("/v2/refine-entry", { setupId });
export const refineDevelopingSetup = (symbol, direction) =>
  post("/v2/refine-developing", { symbol, direction });

// Stock watchlist
export const listBotStockWatches = () => req("/stock/watches");
export const refreshBotStockWatch = (id) =>
  post(`/stock/watches/${encodeURIComponent(id)}/refresh`, { feed: "iex" });
export const closeBotStockWatch = (id, body) =>
  post(`/stock/watches/${encodeURIComponent(id)}/close`, body);

// Verified stock setup workflow
export const saveBotStockWatch = (researchProof) => post("/stock/watches", { researchProof });
export const refreshActiveBotStockWatches = () =>
  post("/stock/watches/refresh-active", { feed: "iex" });
export const reviewBotStockCandles = (row) =>
  post("/stock/candle-review", { row, feed: "iex" });

// Stock performance analytics
export const getBotStockWatchAnalytics = () => req("/stock/watches/analytics");

// Legacy bot auth compatibility: endpoints do not establish a second login.
export const logoutBot = () => req("/auth/logout", { method: "POST" });
export const loginBot = (accessKey) => post("/auth/login", { accessKey });

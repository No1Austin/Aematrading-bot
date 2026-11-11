import { createClient } from "@supabase/supabase-js";

let supabaseAuthClient = null;

function getAuthClient() {
  if (supabaseAuthClient) return supabaseAuthClient;

  const url =
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL;

  const key =
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY;

  if (!url || !key) return null;

  supabaseAuthClient = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  return supabaseAuthClient;
}

async function resolveSupabaseUser(req) {
  const authorization = String(
    req.headers.authorization || ""
  );

  const match = authorization.match(/^Bearer\s+(.+)$/i);

  if (!match) return null;

  const client = getAuthClient();

  if (!client) return null;

  try {
    const { data, error } = await client.auth.getUser(
      match[1].trim()
    );

    if (error || !data?.user?.id) return null;

    return data.user;
  } catch (error) {
    console.error(
      "[BOT SUPABASE AUTH]",
      error?.message || error
    );

    return null;
  }
}

// No additional bot password.
// Populate identity when a valid Supabase token is supplied.
export async function requireBotAccess(req, res, next) {
  const user = await resolveSupabaseUser(req);

  req.botUser = user;
  req.botUserId = user?.id ?? null;
  req.botAuthMethod = user ? "supabase" : "none";

  return next();
}

// For user-owned resources such as stock watches.
export function requireBotIdentity(req, res, next) {
  if (!req.botUser?.id) {
    return res.status(401).json({
      error: "SUPABASE_USER_REQUIRED",
    });
  }

  return next();
}

export async function botAuthStatus(req, res) {
  const user = await resolveSupabaseUser(req);

  res.set("Cache-Control", "no-store");

  return res.json({
    authorized: Boolean(user),
    method: user ? "supabase" : "none",
    authenticationRequired: false,
    userId: user?.id ?? null,
  });
}

export function botLogin(req, res) {
  return res.status(410).json({
    error: "SEPARATE_BOT_LOGIN_DISABLED",
  });
}

export function botLogout(req, res) {
  res.set("Cache-Control", "no-store");

  return res.json({
    authorized: false,
    message: "No separate bot session to terminate",
  });
}
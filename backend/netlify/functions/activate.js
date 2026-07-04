// ============================================================
//  IAWEC — License Validation API (REAL, deployable backend)
//  Serverless function. Works on Netlify Functions, Vercel,
//  or Cloudflare Workers (minor tweaks). Node 18+.
//
//  WHY A BACKEND: the code check must run on a SERVER, not in
//  the app, or anyone can read the app's JS and bypass it.
//  The master/valid codes live here and never ship to the client.
// ============================================================

// --- storage ---------------------------------------------------
// For a real product use a database (Supabase, Firebase, Mongo,
// Postgres). For a simple start, keep valid codes in an env var
// (comma-separated) so they're never in your source code.
//   Netlify: Site settings → Environment variables → VALID_CODES
//   e.g. VALID_CODES = "W1I2Z3A4R1D2S3T4O1N2E0,ANOTHERCODE22CHARS00"
//
// The MASTER (admin) code unlocks ACT. Keep it separate.
//   MASTER_CODE = "W1I2Z3A4R1D2S3T4O1N2E0"

const MASTER_CODE = process.env.MASTER_CODE || "";
const VALID_CODES = (process.env.VALID_CODES || "")
  .split(",").map(s => s.trim()).filter(Boolean);

// In-memory rate limit (per cold start). For production use a
// store like Upstash Redis so it survives restarts.
const hits = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const rec = hits.get(ip) || { n: 0, t: now };
  if (now - rec.t > 60_000) { rec.n = 0; rec.t = now; }   // reset each minute
  rec.n++; hits.set(ip, rec);
  return rec.n > 10;                                        // max 10 tries/min/IP
}

// --- Netlify / Vercel handler ---------------------------------
export async function handler(event) {
  const headers = {
    "Access-Control-Allow-Origin": "*",          // lock to your domain in prod
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json",
  };
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers };
  if (event.httpMethod !== "POST")
    return { statusCode: 405, headers, body: JSON.stringify({ ok: false, error: "Method not allowed" }) };

  const ip = event.headers["x-forwarded-for"] || "unknown";
  if (rateLimited(ip))
    return { statusCode: 429, headers, body: JSON.stringify({ ok: false, error: "Too many attempts. Wait a minute." }) };

  let code = "";
  try { code = (JSON.parse(event.body || "{}").code || "").trim().toUpperCase(); }
  catch { return { statusCode: 400, headers, body: JSON.stringify({ ok: false, error: "Bad request" }) }; }

  // constant-time-ish compare to avoid leaking which char is wrong
  const isMaster = code.length === MASTER_CODE.length && safeEqual(code, MASTER_CODE);
  const isValid  = isMaster || VALID_CODES.some(c => c.length === code.length && safeEqual(code, c));

  if (!isValid)
    return { statusCode: 200, headers, body: JSON.stringify({ ok: false, error: "Invalid code" }) };

  // Issue a signed session token the app stores + re-checks.
  // (For real security sign a JWT with a secret; simplified here.)
  const token = Buffer.from(`${code}:${Date.now()}`).toString("base64");

  return {
    statusCode: 200,
    headers,
    body: JSON.stringify({
      ok: true,
      tier: isMaster ? "admin" : "full",   // "admin" unlocks ACT
      act: isMaster,                        // Admin Control Tool access
      token,
    }),
  };
}

function safeEqual(a, b) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++)
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

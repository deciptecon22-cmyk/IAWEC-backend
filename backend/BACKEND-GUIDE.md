# IAWEC — Backend License Validation (deploy guide)

This makes the activation code REAL: checked on a server, not in the app, so it
can't be bypassed by reading the app's code.

## What you have
`backend/netlify/functions/activate.js` — a serverless function that:
- Keeps valid codes + the MASTER code in **environment variables** (never in code)
- Rate-limits attempts (anti-brute-force)
- Returns `{ ok, tier, act, token }` — `act:true` unlocks the Admin Control Tool

## Deploy it (Netlify — free, ~10 min)
1. Put the `backend/` folder in a GitHub repo (or drag-deploy).
2. netlify.com → Add new site → connect the repo.
3. Site settings → **Environment variables** → add:
   - `MASTER_CODE` = `W1I2Z3A4R1D2S3T4O1N2E0`
   - `VALID_CODES` = comma-separated customer codes (optional)
4. Deploy. Your endpoint is:
   `https://YOUR-SITE.netlify.app/.netlify/functions/activate`

(Vercel/Cloudflare work the same way with tiny tweaks — ask and I'll adapt it.)

## Wire the IAWEC app to it
In the app's `activate()`, replace the local string compare with a fetch:

```js
activate = async () => {
  try {
    const r = await fetch("https://YOUR-SITE.netlify.app/.netlify/functions/activate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: this.state.code }),
    });
    const data = await r.json();
    if (data.ok) {
      localStorage.setItem("iawec_token", data.token);   // remember activation
      this.setState({ activated: true, error: false, screen: data.act ? "act" : "home" });
    } else {
      this.setState({ error: true });
    }
  } catch {
    this.setState({ error: true });   // network/server error
  }
};
```

On next launch, re-validate the stored token with the server before granting
access (don't trust localStorage alone).

## Make it production-grade (when you're serious)
- **Database** of codes (Supabase/Firebase) so you can issue & revoke per customer.
- **Sign a JWT** with a server secret instead of the base64 token.
- **Lock CORS** to your real domain instead of `*`.
- **Per-code seat limits / expiry** for subscriptions and the 7-day trial.
- **Payment webhook** (Stripe/Paddle/Lemon Squeezy) that auto-issues a code on purchase.

## Honest limits
- I wrote real, working code — but I can't run/host the server or click "deploy"
  for you; that's your Netlify account + your env vars.
- A UI-only check (what the app had) is fine for a demo but trivial to bypass.
  This backend is the real fix.

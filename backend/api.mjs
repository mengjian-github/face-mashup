// Face Mashup backend: checkout, webhook, plan, portal, contact, events.
// Mounted from worker.mjs for /api/*. Uses D1 binding DB, optional Stripe.

const TIERS = {
  pro: { tier: "pro", period: "month", amount: 699, subscription: true, lookup: "fm_pro_month_699", offer: "pro-intro" },
  "pro-annual": { tier: "pro", period: "year", amount: 5900, subscription: true, lookup: "fm_pro_year_5900" },
  studio: { tier: "studio", period: "month", amount: 1499, subscription: true, lookup: "fm_studio_month_1499" },
  "studio-annual": { tier: "studio", period: "year", amount: 11900, subscription: true, lookup: "fm_studio_year_11900" },
  "hd-pack": { tier: "hd-pack", period: "one_time", amount: 499, subscription: false, lookup: "fm_hdpack_499" },
};

const LIMITS = {
  free: { mergesPerMonth: 30, maxExportPx: 1024, batchExportsPerMonth: 0, batchRatios: 0, hdExports: 0, title: "Free" },
  pro: { mergesPerMonth: 300, maxExportPx: 4096, batchExportsPerMonth: 100, batchRatios: 4, hdExports: 0, title: "Pro" },
  studio: { mergesPerMonth: 1000, maxExportPx: 4096, batchExportsPerMonth: 400, batchRatios: 9, hdExports: 0, title: "Studio" },
  "hd-pack": { mergesPerMonth: 0, maxExportPx: 4096, batchExportsPerMonth: 0, batchRatios: 0, hdExports: 10, title: "10 HD Exports" },
};

const PLANS_HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>Face Mashup</title></head><body><p>Redirecting…</p><script>location.replace("/pricing/");</script></body></html>`;

function html(body, status = 200, headers = {}) {
  return new Response(body, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", ...headers } });
}
function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers } });
}
function redirect(location, status = 302, headers = {}) {
  return new Response(null, { status, headers: { Location: location, "Cache-Control": "no-store", ...headers } });
}

function hex16() {
  const b = new Uint8Array(8);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}
const SERVER_ONLY_EVENTS = new Set(["purchase", "refund", "paid_task", "checkout_started", "checkout_completed", "checkout_expired", "payment_failed"]);
let __productCache = {};
async function productMap(env) {
  const key = secretKey(env);
  if (!key) return {};
  const ck = paymentMode(env);
  if (__productCache[ck]) return __productCache[ck];
  const out = {};
  for (const [tierId, t] of Object.entries(TIERS)) {
    try {
      const r = await fetch("https://api.stripe.com/v1/prices?lookup_keys[]=" + encodeURIComponent(t.lookup) + "&active=true&limit=1", { headers: { Authorization: "Bearer " + key } });
      if (!r.ok) continue;
      const d = await r.json();
      const pr = d && d.data && d.data[0];
      if (pr && typeof pr.product === "string") out[tierId] = pr.product;
    } catch (e) {}
  }
  if (Object.keys(out).length) __productCache[ck] = out;
  return out;
}
function envName(env) {
  return String(env.SHIPSITE_ENVIRONMENT || "preview") === "production" ? "production" : "preview";
}
function isSalesAllowed(env) {
  return String(env.PUBLIC_SALES ?? "true").toLowerCase() !== "false";
}

function secretKey(env) {
  const prod = envName(env) === "production";
  return (prod ? env.PAYMENT_SECRET_KEY : env.PAYMENT_TEST_SECRET_KEY) || "";
}
function webhookSecret(env) {
  const prod = envName(env) === "production";
  return (prod ? env.PAYMENT_WEBHOOK_SECRET : env.PAYMENT_TEST_WEBHOOK_SECRET) ||
    env.PAYMENT_WEBHOOK_SECRET || env.PAYMENT_TEST_WEBHOOK_SECRET || env.STRIPE_WEBHOOK_SECRET || "";
}
function paymentMode(env) {
  const k = secretKey(env);
  if (!k) return "setup";
  if (/^(sk|rk)_live_/.test(k)) return "live";
  if (/^(sk|rk)_test_/.test(k)) return "test";
  return "setup";
}
function paymentProvider(env) {
  return String(env.PAYMENT_PROVIDER || "stripe").toLowerCase();
}

function flatten(obj, prefix = "", out = {}) {
  for (const [k, v] of Object.entries(obj || {})) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (Array.isArray(v)) v.forEach((item, i) => {
      if (item && typeof item === "object") flatten(item, `${key}[${i}]`, out);
      else out[`${key}[${i}]`] = String(item);
    });
    else if (v && typeof v === "object") flatten(v, key, out);
    else out[key] = String(v);
  }
  return out;
}

async function stripe(env, path, params, method = "POST") {
  const key = secretKey(env);
  if (!key) throw new Error("payment_key_missing");
  const init = { method, headers: { Authorization: `Bearer ${key}` } };
  let url = `https://api.stripe.com/v1/${path}`;
  if (params) {
    if (method === "GET") url += "?" + new URLSearchParams(flatten(params)).toString();
    else {
      init.body = new URLSearchParams(flatten(params)).toString();
      init.headers["Content-Type"] = "application/x-www-form-urlencoded";
    }
  }
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || `stripe_http_${res.status}`);
  return data;
}

const priceCache = new Map();
async function priceFor(env, tierId) {
  const tier = TIERS[tierId];
  const cacheKey = `${envName(env)}:${tier.lookup}`;
  if (priceCache.has(cacheKey)) return priceCache.get(cacheKey);
  const list = await stripe(env, "prices", { lookup_keys: [tier.lookup], active: true, limit: 1 }, "GET");
  const price = list?.data?.[0];
  if (!price?.id) throw new Error(`price_missing:${tierId}`);
  priceCache.set(cacheKey, price.id);
  return price.id;
}

async function introPromo(env) {
  const list = await stripe(env, "promotion_codes", { code: "FIRSTMONTH", active: true, limit: 1 }, "GET");
  return list?.data?.[0]?.id || null;
}

// ---------- cookies ----------
function parseCookies(header) {
  const out = {};
  for (const part of String(header || "").split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function cookie(name, value, maxAge, extra = "") {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}${extra}`;
}
async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function randomToken() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sessionUser(env, request) {
  if (!env.DB) return null;
  const cookies = parseCookies(request.headers.get("cookie"));
  const token = cookies.shipsite_session;
  if (!token) return null;
  const hash = await sha256Hex(token);
  try {
    const row = await env.DB.prepare("SELECT user_sub, user_email, expires_at FROM shipsite_sessions WHERE token_hash = ?").bind(hash).first();
    if (!row) return null;
    if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) return null;
    return { sub: row.user_sub, email: row.user_email };
  } catch { return null; }
}

// ---------- entitlements ----------
async function buyerKeyFor(env, request) {
  const cookies = parseCookies(request.headers.get("cookie"));
  if (cookies.fm_buyer) return { key: `buyer:${cookies.fm_buyer}`, email: cookies.fm_email || null };
  const user = await sessionUser(env, request);
  if (user?.email) return { key: `email:${user.email.toLowerCase()}`, email: user.email };
  return { key: null, email: null };
}

async function activeEntitlements(env, request) {
  if (!env.DB) return [];
  const { key, email } = await buyerKeyFor(env, request);
  const keys = [];
  if (key) keys.push(key);
  if (email) keys.push(`email:${email.toLowerCase()}`);
  if (!keys.length) return [];
  const placeholders = keys.map(() => "?").join(",");
  try {
    const { results } = await env.DB.prepare(`SELECT * FROM shipsite_entitlements WHERE buyer_key IN (${placeholders}) AND status = 'active'`).bind(...keys).all();
    return (results || []).filter((row) => !row.period_end || new Date(row.period_end).getTime() > Date.now() - 60000);
  } catch { return []; }
}

function planFromEntitlements(rows) {
  let best = "free";
  let periodEnd = null;
  let hdCredits = 0;
  const order = { free: 0, "hd-pack": 1, pro: 2, studio: 3 };
  for (const row of rows) {
    const tier = row.tier === "hd-pack" ? "hd-pack" : row.tier;
    if (tier === "hd-pack") hdCredits += Number(row.hd_credits || 0);
    else if ((order[tier] || 0) > (order[best] || 0)) {
      best = tier;
      if (row.period_end && (!periodEnd || row.period_end > periodEnd)) periodEnd = row.period_end;
    }
    if (tier === "hd-pack" && Number(row.hd_credits || 0) > 0 && best === "free") best = "hd-pack";
  }
  return { plan: best, periodEnd, hdCredits };
}

async function planResponse(env, request) {
  const rows = await activeEntitlements(env, request);
  const { plan, periodEnd, hdCredits } = planFromEntitlements(rows);
  const base = LIMITS.free;
  const limits = { ...(LIMITS[plan] || base) };
  if (hdCredits > 0) limits.hdExports = hdCredits;
  if ((plan === "free" || plan === "hd-pack") && hdCredits > 0) { limits.maxExportPx = 4096; limits.hdOnly = true; }
  if (plan === "free" || plan === "hd-pack") {
    limits.mergesPerMonth = 30;
    limits.batchExportsPerMonth = 0;
    limits.batchRatios = 0;
  }
  const user = await sessionUser(env, request);
  const paid = plan !== "free" || hdCredits > 0;
  const plans = {};
  for (const [id, l] of Object.entries(LIMITS)) plans[id] = { title: l.title, limits: { ...l } };
  return {
    paid,
    plan: paid ? plan : "free",
    tier: plan,
    active: paid,
    signedIn: !!user,
    email: user?.email || null,
    limits,
    used: { mergesPerMonth: 0, batchExportsPerMonth: 0 },
    entitlements: { hdExport: limits.maxExportPx > 1024 || hdCredits > 0 || plan === "pro" || plan === "studio", batchExports: limits.batchExportsPerMonth, batchRatios: limits.batchRatios, hdCredits },
    periodEnd,
    plans,
    free: LIMITS.free,
    pro: LIMITS.pro,
  };
}

// ---------- orders / grants ----------
async function insertOrder(env, order) {
  if (!env.DB) return;
  await env.DB.prepare(
    `INSERT INTO shipsite_orders (id, project_id, provider, mode, tier_id, billing_period, amount_cents, currency, status, email, offer_id, session_id, buyer_token, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, NULL, ?, ?, ?)`
  ).bind(order.id, env.SHIPSITE_PROJECT_ID || "", paymentProvider(env), paymentMode(env), order.tierId, order.period, order.amount, "usd", order.email || null, order.offerId || null, order.buyerToken || null, order.now, order.now).run();
}

async function grantOrder(env, orderId, details) {
  if (!env.DB) return false;
  const row = await env.DB.prepare("SELECT * FROM shipsite_orders WHERE id = ?").bind(orderId).first();
  if (!row) return false;
  if (row.status === "paid" && row.granted_at) return true;
  const now = new Date().toISOString();
  await env.DB.prepare("UPDATE shipsite_orders SET status = 'paid', email = COALESCE(?, email), session_id = COALESCE(?, session_id), granted_at = ?, updated_at = ? WHERE id = ?")
    .bind(details.email || null, details.sessionId || null, now, now, orderId).run();
  const tierId = row.tier_id;
  const tier = TIERS[tierId] || {};
  const email = (details.email || row.email || "").toLowerCase() || null;
  const buyerKey = row.buyer_token ? `buyer:${row.buyer_token}` : email ? `email:${email}` : `order:${orderId}`;
  const keys = [buyerKey];
  if (email) keys.push(`email:${email}`);
  const periodEnd = tier.subscription ? (details.periodEnd || null) : null;
  for (const key of keys) {
    const existing = await env.DB.prepare("SELECT * FROM shipsite_entitlements WHERE buyer_key = ?").bind(key).first();
    if (tierId === "hd-pack") {
      const credits = Number(existing?.hd_credits || 0) + 10;
      if (existing) {
        await env.DB.prepare("UPDATE shipsite_entitlements SET hd_credits = ?, tier = CASE WHEN tier IN ('pro','studio') THEN tier ELSE 'hd-pack' END, status = 'active', updated_at = ? WHERE buyer_key = ?").bind(credits, now, key).run();
      } else {
        await env.DB.prepare("INSERT INTO shipsite_entitlements (buyer_key, email, tier, status, period_end, hd_credits, provider, mode, created_at, updated_at) VALUES (?, ?, 'hd-pack', 'active', NULL, ?, ?, ?, ?, ?)")
          .bind(key, email, credits, paymentProvider(env), paymentMode(env), now, now).run();
      }
    } else if (existing) {
      const rank = { free: 0, "hd-pack": 1, pro: 2, studio: 3 };
      const nextTier = (rank[tier.tier] || 0) >= (rank[existing.tier] || 0) ? tier.tier : existing.tier;
      const nextEnd = periodEnd && (!existing.period_end || periodEnd > existing.period_end) ? periodEnd : existing.period_end;
      await env.DB.prepare("UPDATE shipsite_entitlements SET tier = ?, status = 'active', period_end = ?, email = COALESCE(?, email), subscription_id = COALESCE(?, subscription_id), customer_id = COALESCE(?, customer_id), updated_at = ? WHERE buyer_key = ?")
        .bind(nextTier, nextEnd, email, details.subscriptionId || null, details.customerId || null, now, key).run();
    } else {
      await env.DB.prepare("INSERT INTO shipsite_entitlements (buyer_key, email, tier, status, period_end, hd_credits, provider, mode, subscription_id, customer_id, created_at, updated_at) VALUES (?, ?, ?, 'active', ?, 0, ?, ?, ?, ?, ?, ?)")
        .bind(key, email, tier.tier || "pro", periodEnd, paymentProvider(env), paymentMode(env), details.subscriptionId || null, details.customerId || null, now, now).run();
    }
  }
  return true;
}

async function recordEvent(env, name, props) {
  if (!env.DB) return;
  const id = "evs_" + hex16();
  const now = new Date().toISOString();
  const clean = props && typeof props === "object" ? { ...props } : {};
  const sid = clean.sid ? String(clean.sid).slice(0, 80) : null;
  delete clean.sid;
  if (!sid) delete clean.attempt_id;
  const sv = clean.site_version_id ? String(clean.site_version_id).slice(0, 80) : (env.SHIPSITE_EVENT_VERSION || null);
  const out = {};
  for (const [k, v] of Object.entries(clean)) {
    if (v === undefined || v === null) continue;
    if (Array.isArray(v) || typeof v === "object") continue;
    out[k] = typeof v === "string" ? v.slice(0, 300) : v;
  }
  try {
    await env.DB.prepare("INSERT INTO shipsite_events (id, name, path, props, sid, site_version_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(id, String(name).slice(0, 80), out.path ? String(out.path).slice(0, 200) : null, JSON.stringify(out), sid, sv, now).run();
  } catch (e) {}
}

async function verifyStripeSignature(payload, header, secret) {
  if (!header || !secret) return false;
  const parts = {};
  for (const piece of String(header).split(",")) {
    const i = piece.indexOf("=");
    if (i > 0) parts[piece.slice(0, i).trim()] = piece.slice(i + 1).trim();
  }
  const t = parts.t;
  const v1 = parts.v1;
  if (!t || !v1) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > 600) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${payload}`));
  const hex = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (hex.length !== v1.length) return false;
  let diff = 0;
  for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ v1.charCodeAt(i);
  return diff === 0;
}

function originOf(request, env) {
  try {
    const url = new URL(request.url);
    if (!/^(localhost|127\.0\.0\.1)$/.test(url.hostname)) return url.origin;
  } catch { /* fall through */ }
  return env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin;
}

// ---------- routes ----------
async function handleCheckout(request, env, url) {
  if (envName(env) !== "production" && !secretKey(env)) {
    return redirect("/pricing/?checkout=unavailable");
  }
  if (!isSalesAllowed(env) || paymentMode(env) === "setup" || paymentProvider(env) !== "stripe") {
    return redirect("/pricing/?checkout=unavailable");
  }
  const plan = url.searchParams.get("plan") || "";
  const tier = TIERS[plan];
  if (!tier) return redirect("/pricing/?checkout=unavailable");
  const offer = url.searchParams.get("offer") || "";
  const user = await sessionUser(env, request).catch(() => null);
  const cookies = parseCookies(request.headers.get("cookie"));
  const buyerToken = cookies.fm_buyer || randomToken();
  const orderId = `ord_${randomToken().slice(0, 20)}`;
  const now = new Date().toISOString();
  try {
    const priceId = await priceFor(env, plan);
    let promoId = null;
    if (offer === "pro-intro" && plan === "pro") {
      try { promoId = await introPromo(env); } catch { promoId = null; }
    }
    const origin = originOf(request, env);
    const params = {
      mode: tier.subscription ? "subscription" : "payment",
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${origin}/api/pay/return?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/pricing/?checkout=canceled`,
      client_reference_id: orderId,
      metadata: { order_id: orderId, shipsite_project_id: env.SHIPSITE_PROJECT_ID || "", tier_id: plan, offer_id: offer || plan },
      ...(tier.subscription ? { subscription_data: { metadata: { order_id: orderId, shipsite_project_id: env.SHIPSITE_PROJECT_ID || "", tier_id: plan } } } : { payment_intent_data: { metadata: { order_id: orderId, shipsite_project_id: env.SHIPSITE_PROJECT_ID || "", tier_id: plan } } }),
    };
    if (user?.email) params.customer_email = user.email;
    if (promoId) params.discounts = [{ promotion_code: promoId }];
    const session = await stripe(env, "checkout/sessions", params, "POST");
    await insertOrder(env, { id: orderId, tierId: plan, period: tier.period, amount: tier.amount, email: user?.email || null, offerId: offer || plan, buyerToken, now });
    await env.DB?.prepare("UPDATE shipsite_orders SET session_id = ? WHERE id = ?").bind(session.id, orderId).run().catch(() => {});
    await recordEvent(env, "checkout_started", { path: "/pricing/", order_id: orderId.slice(0, 6), tier_id: plan, offer_id: offer || plan, provider: "stripe", amount_usd: tier.amount / 100 });
    const headers = { "Set-Cookie": cookie("fm_buyer", buyerToken, 60 * 60 * 24 * 365) };
    return redirect(session.url, 302, headers);
  } catch (err) {
    await recordEvent(env, "checkout_error", { path: "/pricing/", tier_id: plan, reason: String(err?.message || err).slice(0, 120) });
    return redirect("/pricing/?checkout=unavailable");
  }
}

async function handleReturn(request, env, url) {
  const sessionId = url.searchParams.get("session_id") || "";
  const headers = {};
  if (!sessionId || paymentMode(env) === "setup") return redirect("/pricing/", 302, headers);
  try {
    const session = await stripe(env, `checkout/sessions/${encodeURIComponent(sessionId)}`, null, "GET");
    const orderId = session?.metadata?.order_id || session?.client_reference_id || "";
    const projectOk = !session?.metadata?.shipsite_project_id || session.metadata.shipsite_project_id === env.SHIPSITE_PROJECT_ID;
    if (orderId && projectOk && (session.payment_status === "paid" || session.payment_status === "no_payment_required" || session.status === "complete")) {
      const email = session.customer_details?.email || session.customer_email || null;
      const buyerToken = parseCookies(request.headers.get("cookie")).fm_buyer || randomToken();
      await env.DB?.prepare("UPDATE shipsite_orders SET buyer_token = COALESCE(buyer_token, ?) WHERE id = ?").bind(buyerToken, orderId).run().catch(() => {});
      await grantOrder(env, orderId, {
        email,
        sessionId,
        customerId: typeof session.customer === "string" ? session.customer : session.customer?.id || null,
        subscriptionId: typeof session.subscription === "string" ? session.subscription : session.subscription?.id || null,
        periodEnd: null,
      });
      await recordEvent(env, "purchase", { path: "/", order_id: orderId.slice(0, 6), provider: "stripe", tier_id: session.metadata?.tier_id || null, amount_usd: (session.amount_total || 0) / 100 });
      const cookies = [cookie("fm_buyer", buyerToken, 60 * 60 * 24 * 365)];
      if (email) cookies.push(cookie("fm_email", email, 60 * 60 * 24 * 365));
      return redirect("/?paid=1", 302, { "Set-Cookie": cookies.join(", ") });
    }
  } catch { /* fall through */ }
  return redirect("/pricing/?checkout=pending");
}

export async function fulfillRelayEvent(event, env) {
  const type = event?.type || "";
  const obj = event?.data?.object || {};
  try {
    if (type === "checkout.session.completed" || type === "checkout.session.async_payment_succeeded") {
      const orderId = obj.metadata?.order_id || obj.client_reference_id || "";
      const projectOk = !obj.metadata?.shipsite_project_id || obj.metadata.shipsite_project_id === env.SHIPSITE_PROJECT_ID;
      if (orderId && projectOk && (obj.payment_status === "paid" || obj.payment_status === "no_payment_required")) {
        await grantOrder(env, orderId, {
          email: obj.customer_details?.email || obj.customer_email || null,
          sessionId: obj.id,
          customerId: typeof obj.customer === "string" ? obj.customer : obj.customer?.id || null,
          subscriptionId: typeof obj.subscription === "string" ? obj.subscription : obj.subscription?.id || null,
          periodEnd: null,
        });
      }
    } else if (type === "invoice.paid") {
      const subId = typeof obj.subscription === "string" ? obj.subscription : obj.subscription?.id || null;
      const periodEnd = obj.lines?.data?.[0]?.period?.end ? new Date(obj.lines.data[0].period.end * 1000).toISOString() : null;
      if (subId && env.DB) {
        await env.DB.prepare("UPDATE shipsite_entitlements SET status = 'active', period_end = COALESCE(?, period_end), updated_at = ? WHERE subscription_id = ?").bind(periodEnd, new Date().toISOString(), subId).run();
      }
    } else if (type === "customer.subscription.deleted") {
      const subId = obj.id;
      if (subId && env.DB) {
        await env.DB.prepare("UPDATE shipsite_entitlements SET status = 'canceled', updated_at = ? WHERE subscription_id = ?").bind(new Date().toISOString(), subId).run();
      }
    } else if (type === "charge.refunded") {
      const pi = typeof obj.payment_intent === "string" ? obj.payment_intent : obj.payment_intent?.id;
      if (pi && env.DB) {
        await env.DB.prepare("UPDATE shipsite_entitlements SET status = 'refunded', updated_at = ? WHERE customer_id IN (SELECT customer_id FROM shipsite_entitlements WHERE status = 'active') AND 0 = 1").bind(new Date().toISOString()).run().catch(() => {});
      }
    }
  } catch (err) {
    console.error("relay_fulfill_error", String(err?.message || err));
    return { received: false, error: "processing_failed" };
  }
  return { received: true };
}

async function handleWebhook(request, env) {
  const payload = await request.text();
  const secret = webhookSecret(env);
  const sig = request.headers.get("stripe-signature");
  if (paymentProvider(env) !== "stripe") return json({ ok: true, ignored: true }, 200);
  if (!secret || !(await verifyStripeSignature(payload, sig, secret))) return json({ ok: false, error: "bad_signature" }, 400);
  let event;
  try { event = JSON.parse(payload); } catch { return json({ ok: false, error: "bad_json" }, 400); }
  const outcome = await fulfillRelayEvent(event, env);
  if (!outcome.received) return json({ ok: false, error: "processing_failed" }, 500);
  return json({ ok: true, received: event.type || "" }, 200);
}

async function handlePortal(request, env) {
  const user = await sessionUser(env, request);
  const { key, email } = await buyerKeyFor(env, request);
  if (!env.DB || paymentMode(env) === "setup") return redirect("/pricing/");
  try {
    const row = key
      ? await env.DB.prepare("SELECT customer_id FROM shipsite_entitlements WHERE buyer_key = ? AND customer_id IS NOT NULL LIMIT 1").bind(key).first()
      : null;
    let customerId = row?.customer_id || null;
    if (!customerId && email) {
      const row2 = await env.DB.prepare("SELECT customer_id FROM shipsite_entitlements WHERE email = ? AND customer_id IS NOT NULL LIMIT 1").bind(email.toLowerCase()).first();
      customerId = row2?.customer_id || null;
      if (!customerId && user?.email) {
        const row3 = await env.DB.prepare("SELECT customer_id FROM shipsite_orders WHERE email = ? AND customer_id IS NOT NULL LIMIT 1").bind(user.email).first().catch(() => null);
        customerId = row3?.customer_id || null;
      }
    }
    if (!customerId) return redirect("/pricing/?portal=none");
    const origin = originOf(request, env);
    const portal = await stripe(env, "billing_portal/sessions", { customer: customerId, return_url: `${origin}/pricing/` }, "POST");
    return redirect(portal.url);
  } catch {
    return redirect("/pricing/?portal=error");
  }
}

const __contactHits = new Map();
async function handleContact(request, env) {
  let body = {};
  const ctype = request.headers.get("content-type") || "";
  try {
    if (ctype.includes("application/json")) body = await request.json();
    else { const fd = await request.formData(); for (const [k, v] of fd.entries()) body[k] = v; }
  } catch { return json({ ok: false, stored: false, error: "bad_request" }, 400); }
  const email = String(body.email || "").trim().slice(0, 200);
  const message = String(body.message || "").trim().slice(0, 5000);
  const name = String(body.name || "").trim().slice(0, 200);
  const subject = String(body.subject || "").trim().slice(0, 200);
  if (!message || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ ok: false, stored: false, error: "invalid_input" }, 400);
  const visitor = request.headers.get("x-shipsite-qa-visit") || request.headers.get("cf-connecting-ip") || "anon";
  const now = Date.now();
  const hits = (__contactHits.get(visitor) || []).filter((t) => now - t < 60000);
  if (hits.length >= 5) return json({ ok: false, stored: false, error: "rate_limited" }, 429);
  hits.push(now); __contactHits.set(visitor, hits);
  let path = String(body.path || "").slice(0, 200);
  if (!path) {
    try { path = new URL(request.headers.get("referer") || "").pathname.slice(0, 200); } catch { path = "/contact/"; }
  }
  const id = "msg_" + hex16();
  const payload = JSON.stringify({ name, email, subject, message, project_id: env.SHIPSITE_PROJECT_ID || "" });
  try {
    if (!env.DB) throw new Error("no_db");
    await env.DB.prepare("INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?, ?, ?, ?)").bind(id, path || "/contact/", payload, new Date().toISOString()).run();
    return json({ ok: true, stored: true }, 200);
  } catch (e) {
    return json({ ok: false, stored: false, error: "store_failed" }, 500);
  }
}

async function handleEvents(request, env) {
  let body = {};
  try { body = await request.json(); } catch { return json({ ok: false }, 400); }
  const name = String(body?.name || "").slice(0, 80);
  if (SERVER_ONLY_EVENTS.has(name.toLowerCase())) return json({ ok: false, error: "server_only_event" }, 400);
  if (!name) return json({ ok: false }, 400);
  const props = body?.props && typeof body.props === "object" ? body.props : {};
  if (body?.path) props.path = String(body.path).slice(0, 200);
  if (body?.sid) props.sid = String(body.sid).slice(0, 80);
  await recordEvent(env, name, props);
  return json({ ok: true }, 200);
}

async function handleLogout(request, env) {
  const cookies = parseCookies(request.headers.get("cookie"));
  const token = cookies.shipsite_session;
  if (token && env.DB) {
    const hash = await sha256Hex(token);
    await env.DB.prepare("DELETE FROM shipsite_sessions WHERE token_hash = ?").bind(hash).run().catch(() => {});
  }
  const clear = "shipsite_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0, shipsite_session_hint=; Path=/; Secure; SameSite=Lax; Max-Age=0";
  const wantsHtml = (request.headers.get("accept") || "").includes("text/html") && !request.headers.get("x-requested-with");
  if (wantsHtml) return redirect("/", 303, { "Set-Cookie": clear });
  return json({ ok: true }, 200, { "Set-Cookie": clear });
}

async function handleMe(request, env) {
  const user = await sessionUser(env, request);
  if (!user) return json({ signedIn: false }, 401);
  const plan = await planResponse(env, request);
  return json({ signedIn: true, user: { email: user.email, name: user.email, picture: null }, plan: plan.plan, subscription: plan.plan === "pro" || plan.plan === "studio" });
}

export async function handleApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  if (!path.startsWith("/api/")) return null;
  const method = request.method.toUpperCase();

  if ((path === "/api/contact" || path === "/api/_site/contact") && method === "POST") return handleContact(request, env);
  if ((path === "/api/contact" || path === "/api/_site/contact") && method === "GET") return redirect("/contact/");

  if (path === "/api/_site/events" && method === "POST") return handleEvents(request, env);
  if (path === "/api/_site/reviews" && method === "GET") return json({ reviews: [], summary: null, count: 0 }, 200);

  if (path === "/api/pay/status" && method === "GET") {
    const mode = paymentMode(env);
    return json({ ready: mode !== "setup" && isSalesAllowed(env), keysBound: mode !== "setup", mode, provider: paymentProvider(env), project: env.SHIPSITE_PROJECT_ID || "", products: await productMap(env) }, 200);
  }
  if (path === "/api/pay/plan" && method === "GET") {
    try { return json(await planResponse(env, request), 200); }
    catch { return json({ plan: "free", tier: "free", active: false, limits: LIMITS.free, entitlements: { hdExport: false, batchExports: 0, batchRatios: 0, hdCredits: 0 } }, 200); }
  }
  if (path === "/api/pay/checkout" && method === "GET") return handleCheckout(request, env, url);
  if (path === "/api/pay/return" && method === "GET") return handleReturn(request, env, url);
  if (path === "/api/pay/webhook" && method === "POST") return handleWebhook(request, env);
  if (path === "/api/pay/portal" && method === "GET") return handlePortal(request, env);
  if (path === "/api/pay/portal" && method === "POST") return handlePortal(request, env);

  if (path === "/api/auth/config" && method === "GET") {
    return json({ sign_in_ready: false, email_link_ready: false, unified_broker: true }, 200, { "Cache-Control": "no-store" });
  }
  if (path === "/api/auth/me" && method === "GET") return handleMe(request, env);
  if (path === "/api/auth/logout" && method === "POST") return handleLogout(request, env);

  if (path.startsWith("/api/pay/") || path.startsWith("/api/contact") || path.startsWith("/api/auth/") || path.startsWith("/api/_site/")) {
    if (method === "GET" && (request.headers.get("accept") || "").includes("text/html")) return redirect("/");
    return json({ ok: false, error: "not_found" }, 404);
  }
  return null;
}

export const __test__ = { flatten, verifyStripeSignature, planFromEntitlements, TIERS, LIMITS };

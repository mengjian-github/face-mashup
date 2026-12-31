// Functional gate for Face Mashup. Run against a deployed site:
//   SHIPSITE_URL=https://... SHIPSITE_BROWSER=chromium node checks/verify-live.mjs
import { chromium, webkit } from "playwright";
import zlib from "node:zlib";

const BASE = (process.env.SHIPSITE_URL || "http://localhost:4173").replace(/\/$/, "");
const BROWSER = process.env.SHIPSITE_BROWSER || "chromium";
const ROUTES = ["/", "/pricing/", "/contact/", "/terms/", "/privacy/", "/cookies/", "/refund/"];

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}
// A 320x320 PNG with a soft skin-toned oval head on a plain background.
function makePng(seed) {
  const w = 320, h = 320;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const o = y * (w * 3 + 1) + 1 + x * 3;
      const dx = (x - 160) / 95, dy = (y - 165) / 120;
      const d = dx * dx + dy * dy;
      let r = 232, g = 236, b = 240;
      if (d < 1) {
        const shade = 1 - d * 0.25;
        r = Math.round((213 + seed * 12) * shade);
        g = Math.round((172 - seed * 14) * shade);
        b = Math.round((140 - seed * 10) * shade);
        // eyes and mouth
        if (Math.hypot((x - 128) / 12, (y - 145) / 7) < 1 || Math.hypot((x - 192) / 12, (y - 145) / 7) < 1) {
          r = 40 + seed * 20; g = 30; b = 30;
        }
        if (Math.hypot((x - 160) / 34, (y - 215) / (6 + seed * 3)) < 1) {
          r = 150; g = 70; b = 70;
        }
      }
      raw[o] = Math.max(0, Math.min(255, r));
      raw[o + 1] = Math.max(0, Math.min(255, g));
      raw[o + 2] = Math.max(0, Math.min(255, b));
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
const FIX_A = { name: "person-a.png", mimeType: "image/png", buffer: makePng(0) };
const FIX_B = { name: "person-b.png", mimeType: "image/png", buffer: makePng(1) };

const controls = [];
const downloads = [];
const overflow = [];
const consoleErrors = [];
const failedRequests = [];

function isCspNotice(t) {
  return /Report Only/i.test(t) || /report-only mode/i.test(t);
}
function pushCtrl(name, ok, detail) {
  controls.push({ name, ok: !!ok, detail: String(detail).slice(0, 120) });
}

async function run(browserType, label) {
  const browser = await browserType.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const tag = (s) => `[${label}] ${s}`;
  page.on("console", (m) => {
    if (m.type() === "error" && !isCspNotice(m.text())) consoleErrors.push(tag(m.text()).slice(0, 200));
  });
  page.on("requestfailed", (r) => {
    if (r.url().startsWith(BASE)) failedRequests.push(tag(r.url()).slice(0, 200));
  });
  page.on("response", (r) => {
    if (r.url().startsWith(BASE) && r.status() >= 400) failedRequests.push(tag(`${r.status()} ${r.url()}`).slice(0, 200));
  });

  // ---- Home: tool with real uploaded photos ----
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  const tool = page.locator('[data-tool="face-mashup-blend"]');
  pushCtrl("tool present", (await tool.count()) === 1, "home tool root");
  const idleState = await tool.getAttribute("data-state");
  pushCtrl("idle state", idleState === "idle", `data-state=${idleState}`);
  const notReady = await page.locator("[data-primary]").getAttribute("aria-disabled");
  pushCtrl("primary not-ready", notReady === "true", `aria-disabled=${notReady}`);

  await page.setInputFiles("#photo_a", FIX_A);
  await page.setInputFiles("#photo_b", FIX_B);
  await page.waitForFunction(() => document.querySelectorAll(".fm-drop.is-ready").length === 2, null, { timeout: 10000 });
  const readyAttr = await page.locator("[data-primary]").getAttribute("aria-disabled");
  pushCtrl("primary ready", readyAttr === null, `aria-disabled=${readyAttr}`);

  // Press start once and wait for the result.
  await page.locator("[data-primary]").click();
  await page.waitForSelector('[data-tool="face-mashup-blend"][data-state="done"] [data-result="true"]', { timeout: 20000 });
  const resultInfo = await page.evaluate(() => {
    const c = document.querySelector("canvas.fm-result-canvas");
    if (!c) return null;
    const r = c.getBoundingClientRect();
    return { w: c.width, h: c.height, boxW: Math.round(r.width), boxH: Math.round(r.height) };
  });
  pushCtrl("blend result", resultInfo && resultInfo.boxW > 50 && resultInfo.boxH > 50, JSON.stringify(resultInfo));

  // Ratio slider changes the result and shows its value.
  const before = await page.evaluate(() => document.querySelector("canvas.fm-result-canvas")?.toDataURL().length || 0);
  await page.locator("#fm-ratio").evaluate((el) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(el, "80");
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.waitForTimeout(200);
  const ratioOut = (await page.locator("[data-ratio-value]").textContent())?.trim();
  const after = await page.evaluate(() => document.querySelector("canvas.fm-result-canvas")?.toDataURL().length || 0);
  const srcChanged = await page.evaluate(() => document.querySelector("canvas.fm-result-canvas")?.toDataURL().slice(-200) || "");
  pushCtrl("ratio slider", ratioOut === "80%" && after > 0 && after !== before, `output=${ratioOut} len ${before}->${after} ${srcChanged.length > 0}`);

  // Result controls inside first screen at 1440x900.
  const rects = await page.evaluate(() => {
    const sel = [".fm-drop", "[data-primary]", "#fm-ratio", ".fm-result-canvas", "[data-export]"];
    const out = {};
    for (const s of sel) {
      const els = [...document.querySelectorAll(s)];
      const el = els[els.length - 1];
      if (!el) { out[s] = null; continue; }
      const r = el.getBoundingClientRect();
      out[s] = { top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height) };
    }
    return { inner: window.innerHeight, out };
  });
  const fit = Object.entries(rects.out).every(([, v]) => v && v.bottom <= rects.inner + 1 && v.h > 0);
  pushCtrl("first screen fits", fit, JSON.stringify(rects));

  // Download PNG.
  const [dl] = await Promise.all([
    page.waitForEvent("download", { timeout: 10000 }),
    page.locator("[data-export]").click(),
  ]);
  const dlPath = await dl.path();
  const fs = await import("node:fs/promises");
  const bytes = await fs.readFile(dlPath);
  const isPng = bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  controls.push({ name: "download png", ok: isPng && bytes.length > 1000, detail: `${isPng ? "PNG" : "bad"} ${bytes.length} bytes` });
  downloads.push({ name: "png", ok: isPng && bytes.length > 1000, type: "PNG", bytes: bytes.length });

  // More options: swap, manual align, reset.
  await page.locator(".fm-more summary").click();
  await page.getByRole("button", { name: /swap/i }).click();
  await page.waitForTimeout(150);
  const swapOk = await page.evaluate(() => {
    const names = [...document.querySelectorAll(".fm-file-name")].map((e) => e.textContent);
    return names.length === 2;
  });
  pushCtrl("swap photos", swapOk, "swapped names present");
  await page.getByRole("button", { name: /align by hand/i }).click();
  await page.waitForSelector("[data-manual-align]", { timeout: 5000 });
  const manualPts = await page.locator(".fm-point").count();
  pushCtrl("manual align points", manualPts >= 6, `${manualPts} points`);
  // Move one point with the keyboard; result canvas updates.
  await page.locator(".fm-point").first().focus();
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(150);
  pushCtrl("keyboard landmark move", (await page.locator(".fm-point").first().getAttribute("style"))?.includes("left"), "point moved");
  await page.getByRole("button", { name: /reset the blend/i }).click();
  await page.waitForTimeout(150);
  pushCtrl("reset blend", (await tool.getAttribute("data-state")) === "idle", `state=${await tool.getAttribute("data-state")}`);

  // Sample action produces a real result without uploading.
  await page.locator(".fm-sample-btn").click();
  await page.waitForSelector('[data-tool="face-mashup-blend"][data-state="done"] [data-result="true"]', { timeout: 20000 });
  pushCtrl("try sample", true, "sample pair blended");

  // Paywall card present with the entry offer checkout link.
  const offerHref = await page.locator("[data-shipsite-paywall] a[data-shipsite-checkout]").first().getAttribute("href").catch(() => null);
  pushCtrl("result offer checkout", !!offerHref && offerHref.includes("/api/pay/checkout") && offerHref.includes("plan="), offerHref || "none");

  // ---- Pricing ----
  await page.goto(BASE + "/pricing/", { waitUntil: "networkidle" });
  const tiers = await page.locator("[data-tier]").count();
  pushCtrl("pricing tiers", tiers >= 3, `${tiers} tier cards`);
  const monthlyHref = await page.locator('a[data-shipsite-checkout]').first().getAttribute("href");
  const annualBtn = page.getByRole("button", { name: /annual/i }).first();
  let annualHref = "";
  if (await annualBtn.count()) {
    await annualBtn.click();
    await page.waitForTimeout(150);
    annualHref = await page.locator('a[data-shipsite-checkout]').first().getAttribute("href");
  }
  pushCtrl("billing toggle", !!annualHref && annualHref !== monthlyHref, `${monthlyHref} -> ${annualHref}`);
  const pricingCtas = await page.locator("a[data-shipsite-checkout]").count();
  pushCtrl("pricing checkout links", pricingCtas >= 2, `${pricingCtas} links`);

  // ---- Contact form ----
  await page.goto(BASE + "/contact/", { waitUntil: "networkidle" });
  const form = page.locator("form[data-shipsite-contact]");
  pushCtrl("contact form", (await form.count()) === 1, "form present");
  await form.locator('input[name="email"]').fill("visitor@example.com");
  await form.locator('textarea[name="message"]').fill("The blend slider works well, but I would like a wider export. Testing the contact form from verify-live.");
  await form.locator('button[type="submit"]').click();
  await page.waitForFunction(() => {
    const el = document.querySelector("p[data-shipsite-status]");
    const t = el && el.textContent ? el.textContent.trim() : "";
    return t.length > 0 && !/Sending|发送中/.test(t);
  }, null, { timeout: 15000 });
  const cStatus = (await page.locator("p[data-shipsite-status]").textContent())?.trim() || "";
  const cClass = (await page.locator("p[data-shipsite-status]").getAttribute("class")) || "";
  pushCtrl("contact submit", cStatus.length > 0 && !/is-error/.test(cClass), `status="${cStatus.slice(0, 80)}"`);

  // ---- Legal pages render ----
  for (const route of ["/terms/", "/privacy/", "/cookies/", "/refund/"]) {
    await page.goto(BASE + route, { waitUntil: "networkidle" });
    const h1 = await page.locator("h1").first().textContent();
    pushCtrl(`page ${route}`, !!h1 && h1.trim().length > 2, (h1 || "").trim());
    // overflow at 390 for every route later
  }
  // Overflow at phone width for every route.
  const mob = await ctx.newPage();
  await mob.setViewportSize({ width: 390, height: 844 });
  for (const route of ROUTES) {
    await mob.goto(BASE + route, { waitUntil: "networkidle" });
    const sw = await mob.evaluate(() => document.documentElement.scrollWidth);
    if (sw > 391) overflow.push(`${route} scrollWidth=${sw}`);
  }
  await mob.close();
  await ctx.close();

  // ---- Phone core flow (390x844, touch, no WebGPU) ----
  if (label === "chromium") {
    const pctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      acceptDownloads: true,
      userAgent: undefined,
    });
    const p = await pctx.newPage();
    await p.addInitScript(() => { delete Navigator.prototype.gpu; });
    p.on("console", (m) => {
      if (m.type() === "error" && !isCspNotice(m.text())) consoleErrors.push(`[phone] ${m.text()}`.slice(0, 200));
    });
    p.on("requestfailed", (r) => {
      if (r.url().startsWith(BASE)) failedRequests.push(`[phone] ${r.url()}`.slice(0, 200));
    });
    await p.goto(BASE + "/", { waitUntil: "networkidle" });
    const pTool = p.locator('[data-tool="face-mashup-blend"]');
    pushCtrl("phone tool visible", await pTool.isVisible(), "tool on first screen");
    const toolTop = await pTool.evaluate((el) => el.getBoundingClientRect().top);
    pushCtrl("phone tool in first screen", toolTop < 844, `top=${Math.round(toolTop)}`);
    await p.setInputFiles("#photo_a", FIX_A);
    await p.setInputFiles("#photo_b", FIX_B);
    await p.waitForFunction(() => document.querySelectorAll(".fm-drop.is-ready").length === 2, null, { timeout: 10000 });
    const pBtn = p.locator("[data-primary]");
    const pBottom = await pBtn.evaluate((el) => el.getBoundingClientRect().bottom);
    pushCtrl("phone start in first screen", pBottom <= 844, `bottom=${Math.round(pBottom)}`);
    await pBtn.click();
    await p.waitForSelector('[data-tool="face-mashup-blend"][data-state="done"] [data-result="true"]', { timeout: 20000 });
    pushCtrl("phone blend result", true, "result rendered on phone");
    const [pdl] = await Promise.all([
      p.waitForEvent("download", { timeout: 10000 }),
      p.locator("[data-export]").click(),
    ]);
    const pbytes = await fs.readFile(await pdl.path());
    const pPng = pbytes.length > 8 && pbytes[0] === 0x89 && pbytes[1] === 0x50;
    pushCtrl("phone download png", pPng && pbytes.length > 1000, `${pbytes.length} bytes`);
    const psw = await p.evaluate(() => document.documentElement.scrollWidth);
    if (psw > 391) overflow.push(`/ (phone after result) scrollWidth=${psw}`);
    await pctx.close();
  }
  await browser.close();
}

const bt = BROWSER === "webkit" ? webkit : chromium;
try {
  await run(bt, BROWSER);
} catch (e) {
  pushCtrl("run", false, String(e && e.message ? e.message : e).slice(0, 200));
}

const ok =
  controls.every((c) => c.ok) &&
  downloads.every((d) => d.ok) &&
  overflow.length === 0 &&
  consoleErrors.length === 0 &&
  failedRequests.length === 0;

console.log("VERIFY_LIVE " + JSON.stringify({ controls, downloads, overflow, consoleErrors, failedRequests }));
process.exit(ok ? 0 : 1);

"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { OfferCard, LimitCard } from "@/components/Paywall";
import { ENTRY_OFFER, FREE_LIMITS, PRO_LIMITS } from "@/lib/pricing";
import { formatString, type UiStrings } from "@/lib/ui-strings";

type Pt = { x: number; y: number };
type Photo = { img: HTMLImageElement; name: string; url: string; points: Pt[]; sample?: boolean };
type ToolState = "idle" | "working" | "done" | "error";

const CANON: Pt[] = [
  { x: 0.36, y: 0.42 },
  { x: 0.64, y: 0.42 },
  { x: 0.5, y: 0.55 },
  { x: 0.42, y: 0.68 },
  { x: 0.58, y: 0.68 },
];
const POINT_LABELS = ["Left eye", "Right eye", "Nose", "Left mouth corner", "Right mouth corner"];
const FREE_SIZE = FREE_LIMITS.maxExportPx;
const PAID_SIZE = PRO_LIMITS.maxExportPx;
const MAX_FILE = 30 * 1024 * 1024;

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/** Estimate the face box from skin-tone pixels, then place five landmarks by face proportions. */
function detectPoints(img: HTMLImageElement): Pt[] {
  try {
    const W = 96;
    const H = 96;
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return CANON;
    ctx.drawImage(img, 0, 0, W, H);
    const data = ctx.getImageData(0, 0, W, H);
    let x0 = W, y0 = H, x1 = 0, y1 = 0, count = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const r = data.data[i], g = data.data[i + 1], b = data.data[i + 2];
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        if (r > 95 && g > 40 && b > 20 && mx - mn > 15 && Math.abs(r - g) > 15 && r > g && r > b) {
          count++;
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    let bx0 = 0.25, by0 = 0.18, bx1 = 0.75, by1 = 0.86;
    if (count > W * H * 0.02 && x1 - x0 > W * 0.15 && y1 - y0 > H * 0.15) {
      bx0 = x0 / W;
      by0 = y0 / H;
      bx1 = x1 / W;
      by1 = y1 / H;
    }
    const bw = clamp(bx1 - bx0, 0.3, 0.9);
    const bh = clamp((by1 - by0) * 1.15, 0.35, 0.9);
    const cx = (bx0 + bx1) / 2;
    const cy = (by0 + by1) / 2;
    return [
      { x: cx - bw * 0.22, y: cy - bh * 0.14 },
      { x: cx + bw * 0.22, y: cy - bh * 0.14 },
      { x: cx, y: cy + bh * 0.04 },
      { x: cx - bw * 0.14, y: cy + bh * 0.24 },
      { x: cx + bw * 0.14, y: cy + bh * 0.24 },
    ].map((p) => ({ x: clamp(p.x, 0.05, 0.95), y: clamp(p.y, 0.05, 0.95) }));
  } catch {
    return CANON;
  }
}

function alignedCanvas(photo: Photo, size: number): HTMLCanvasElement | null {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);
  const w = photo.img.naturalWidth || photo.img.width;
  const h = photo.img.naturalHeight || photo.img.height;
  const lp = { x: photo.points[0].x * w, y: photo.points[0].y * h };
  const rp = { x: photo.points[1].x * w, y: photo.points[1].y * h };
  const tl = { x: CANON[0].x * size, y: CANON[0].y * size };
  const tr = { x: CANON[1].x * size, y: CANON[1].y * size };
  const svx = rp.x - lp.x, svy = rp.y - lp.y;
  const dvx = tr.x - tl.x, dvy = tr.y - tl.y;
  const s = Math.hypot(dvx, dvy) / Math.max(1, Math.hypot(svx, svy));
  const ang = Math.atan2(dvy, dvx) - Math.atan2(svy, svx);
  ctx.save();
  ctx.translate(tl.x, tl.y);
  ctx.rotate(ang);
  ctx.scale(s, s);
  ctx.translate(-lp.x, -lp.y);
  ctx.drawImage(photo.img, 0, 0, w, h);
  ctx.restore();
  return c;
}

function blendPhotos(a: Photo, b: Photo, ratio: number, size: number): ImageData | null {
  const ca = alignedCanvas(a, size);
  const cb = alignedCanvas(b, size);
  if (!ca || !cb) return null;
  const xa = ca.getContext("2d");
  const xb = cb.getContext("2d");
  if (!xa || !xb) return null;
  const da = xa.getImageData(0, 0, size, size);
  const db = xb.getImageData(0, 0, size, size);
  const out = xa.createImageData(size, size);
  const r = clamp(ratio, 0, 100) / 100;
  const ir = 1 - r;
  for (let i = 0; i < da.data.length; i += 4) {
    out.data[i] = da.data[i] * ir + db.data[i] * r;
    out.data[i + 1] = da.data[i + 1] * ir + db.data[i + 1] * r;
    out.data[i + 2] = da.data[i + 2] * ir + db.data[i + 2] * r;
    out.data[i + 3] = 255;
  }
  return out;
}

/** Draw one synthetic sample portrait (no text, no real person). */
function makeSample(seed: number): { dataUrl: string; points: Pt[] } {
  const S = 640;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const ctx = c.getContext("2d");
  if (!ctx) return { dataUrl: "", points: CANON };
  ctx.fillStyle = seed === 0 ? "#cfe0c3" : "#dfd8c8";
  ctx.fillRect(0, 0, S, S);
  const skin = seed === 0 ? "#c8976c" : "#eec49e";
  const shade = seed === 0 ? "#ad7d55" : "#d8a97f";
  const hair = seed === 0 ? "#2c1e17" : "#7d4b2b";
  // shoulders
  ctx.fillStyle = seed === 0 ? "#3d5a4c" : "#7a5d4a";
  ctx.beginPath();
  ctx.ellipse(S / 2, S * 1.04, S * 0.36, S * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();
  // neck
  ctx.fillStyle = shade;
  ctx.fillRect(S * 0.43, S * 0.62, S * 0.14, S * 0.18);
  // head
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.ellipse(S * 0.5, S * 0.46, S * 0.215, S * 0.265, 0, 0, Math.PI * 2);
  ctx.fill();
  // hair
  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.ellipse(S * 0.5, S * 0.32, S * 0.232, S * 0.15, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  if (seed === 0) {
    ctx.fillRect(S * 0.268, S * 0.31, S * 0.06, S * 0.24);
    ctx.fillRect(S * 0.672, S * 0.31, S * 0.06, S * 0.24);
  } else {
    ctx.beginPath();
    ctx.ellipse(S * 0.5, S * 0.27, S * 0.24, S * 0.09, 0, Math.PI, Math.PI * 2);
    ctx.fill();
  }
  // brows
  ctx.strokeStyle = hair;
  ctx.lineWidth = S * 0.014;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(S * 0.36, S * 0.395);
  ctx.lineTo(S * 0.45, S * 0.385);
  ctx.moveTo(S * 0.55, S * 0.385);
  ctx.lineTo(S * 0.64, S * 0.395);
  ctx.stroke();
  // eyes
  for (const ex of [0.41, 0.59]) {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.ellipse(S * ex, S * 0.44, S * 0.048, S * 0.026, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = seed === 0 ? "#3b2b1c" : "#4a5f6b";
    ctx.beginPath();
    ctx.arc(S * ex, S * 0.44, S * 0.02, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#14170c";
    ctx.beginPath();
    ctx.arc(S * ex, S * 0.44, S * 0.009, 0, Math.PI * 2);
    ctx.fill();
  }
  // nose
  ctx.strokeStyle = shade;
  ctx.lineWidth = S * 0.012;
  ctx.beginPath();
  ctx.moveTo(S * 0.5, S * 0.46);
  ctx.lineTo(S * 0.492, S * 0.545);
  ctx.lineTo(S * 0.52, S * 0.552);
  ctx.stroke();
  // mouth
  ctx.fillStyle = seed === 0 ? "#9c4a40" : "#b0574c";
  ctx.beginPath();
  ctx.moveTo(S * 0.44, S * 0.62);
  ctx.quadraticCurveTo(S * 0.5, S * 0.648, S * 0.56, S * 0.62);
  ctx.quadraticCurveTo(S * 0.5, S * 0.612, S * 0.44, S * 0.62);
  ctx.fill();
  return {
    dataUrl: c.toDataURL("image/png"),
    points: [
      { x: 0.41, y: 0.44 },
      { x: 0.59, y: 0.44 },
      { x: 0.5, y: 0.53 },
      { x: 0.44, y: 0.62 },
      { x: 0.56, y: 0.62 },
    ],
  };
}

function loadImage(src: string, name: string): Promise<Photo> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ img, name, url: src, points: detectPoints(img) });
    img.onerror = () => reject(new Error("decode"));
    img.src = src;
  });
}

function monthKey(): string {
  const d = new Date();
  return `fm_merges_${d.getFullYear()}_${d.getMonth() + 1}`;
}

function PhotoDrop({
  slot,
  photo,
  label,
  strings,
  onFile,
  onClear,
  error,
}: {
  slot: "a" | "b";
  photo: Photo | null;
  label: string;
  strings: UiStrings;
  onFile: (file: File) => void;
  onClear: () => void;
  error?: string;
}) {
  const [over, setOver] = useState(false);
  const inputId = `photo_${slot}`;
  return (
    <div className="fm-drop-wrap">
      <label
        className={`fm-field-label fm-drop${over ? " is-dragover" : ""}${photo ? " is-ready" : ""}`}
        htmlFor={inputId}
        data-photo-zone={slot}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const file = e.dataTransfer?.files?.[0];
          if (file) onFile(file);
        }}
      >
        <span className="fm-drop-caption">{label}</span>
        <input
          id={inputId}
          name={inputId}
          aria-label={formatString(strings.photoInputAria, { slot })}
          data-tool-input={`photo-${slot}`}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/*"
          className="fm-file-input"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onFile(file);
          }}
          onClick={(e) => {
            (e.target as HTMLInputElement).value = "";
          }}
        />
        {photo ? (
          <div className="fm-drop-ready">
            <img className="fm-thumb" src={photo.url} alt="" width={56} height={56} />
            <div className="fm-drop-meta">
              <span className="fm-file-name">{photo.name}</span>
              <span className="fm-drop-actions">
                <span className="fm-choose-btn">{strings.replacePhoto}</span>
                <button
                  type="button"
                  className="fm-text-btn"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onClear();
                  }}
                >
                  {strings.removePhoto}
                </button>
              </span>
            </div>
          </div>
        ) : (
          <div className="fm-drop-empty">
            <span className="fm-drop-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 16V5m0 0-4 4m4-4 4 4" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" strokeLinecap="round" />
              </svg>
            </span>
            <span className="fm-choose-btn">{strings.choosePhoto}</span>
            <span className="fm-drop-hint">{strings.dropHint}</span>
          </div>
        )}
      </label>
      {error ? (
        <p className="fm-field-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function LandmarkOverlay({
  photo,
  onMove,
}: {
  photo: Photo;
  onMove: (index: number, x: number, y: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div className="fm-landmark-stage" ref={ref}>
      <img src={photo.url} alt="" draggable={false} />
      {photo.points.map((p, i) => (
        <button
          key={i}
          type="button"
          className="fm-point"
          style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
          aria-label={POINT_LABELS[i]}
          onPointerDown={(e) => {
            e.preventDefault();
            const stage = ref.current;
            if (!stage) return;
            const rect = stage.getBoundingClientRect();
            const move = (ev: PointerEvent) => {
              onMove(i, clamp((ev.clientX - rect.left) / rect.width, 0.02, 0.98), clamp((ev.clientY - rect.top) / rect.height, 0.02, 0.98));
            };
            const up = () => {
              window.removeEventListener("pointermove", move);
              window.removeEventListener("pointerup", up);
            };
            window.addEventListener("pointermove", move);
            window.addEventListener("pointerup", up);
          }}
          onKeyDown={(e) => {
            const step = e.shiftKey ? 0.05 : 0.01;
            if (e.key === "ArrowLeft") { e.preventDefault(); onMove(i, clamp(p.x - step, 0.02, 0.98), p.y); }
            else if (e.key === "ArrowRight") { e.preventDefault(); onMove(i, clamp(p.x + step, 0.02, 0.98), p.y); }
            else if (e.key === "ArrowUp") { e.preventDefault(); onMove(i, p.x, clamp(p.y - step, 0.02, 0.98)); }
            else if (e.key === "ArrowDown") { e.preventDefault(); onMove(i, p.x, clamp(p.y + step, 0.02, 0.98)); }
          }}
        />
      ))}
    </div>
  );
}

export function FaceMashupTool({ strings }: { strings: UiStrings }) {
  const s = strings;
  const [a, setA] = useState<Photo | null>(null);
  const [b, setB] = useState<Photo | null>(null);
  const [errA, setErrA] = useState("");
  const [errB, setErrB] = useState("");
  const [ratio, setRatio] = useState(50);
  const [status, setStatus] = useState<string>(s.startNotReady);
  const [state, setState] = useState<ToolState>("idle");
  const [errorCode, setErrorCode] = useState("");
  const [manual, setManual] = useState(false);
  const [result, setResult] = useState<ImageData | null>(null);
  const [merges, setMerges] = useState(0);
  const [limitHit, setLimitHit] = useState(false);
  const [plan, setPlan] = useState<string>("free");
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const paid = plan !== "free" && plan !== "";
  const exportSize = paid ? PAID_SIZE : FREE_SIZE;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(monthKey());
      if (raw) setMerges(parseInt(raw, 10) || 0);
    } catch { /* private mode */ }
    fetch("/api/pay/plan")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j && typeof j.plan === "string") setPlan(j.plan);
        else if (j && typeof j.tier === "string") setPlan(j.tier);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!result || !canvasRef.current) return;
    const c = canvasRef.current;
    const size = Math.round(Math.sqrt(result.width));
    if (c.width !== result.width || c.height !== result.height) {
      c.width = result.width;
      c.height = result.height;
    }
    const ctx = c.getContext("2d");
    if (ctx) {
      ctx.putImageData(result, 0, 0);
      void size;
    }
  }, [result]);

  const bumpMerges = useCallback(() => {
    setMerges((prev) => {
      const next = prev + 1;
      try {
        localStorage.setItem(monthKey(), String(next));
      } catch { /* ignore */ }
      return next;
    });
  }, []);

  const doBlend = useCallback(
    async (opts: { a?: Photo | null; b?: Photo | null; ratio?: number; count?: boolean } = {}) => {
      const pa = opts.a ?? a;
      const pb = opts.b ?? b;
      const r = opts.ratio ?? ratio;
      if (!pa || !pb) {
        setStatus(!pa ? s.needA : s.needB);
        return;
      }
      if (opts.count !== false && !paid && merges >= FREE_LIMITS.mergesPerMonth) {
        setLimitHit(true);
        return;
      }
      setErrorCode("");
      setLimitHit(false);
      setState("working");
      setStatus(s.startWorkingStage);
      await new Promise((res) => setTimeout(res, 30));
      const data = blendPhotos(pa, pb, r, FREE_SIZE);
      if (!data) {
        setState("error");
        setErrorCode("errorNoCanvas");
        setStatus(s.errorNoCanvas);
        return;
      }
      setResult(data);
      setState("done");
      setStatus(formatString(s.blendReady, { ratio: Math.round(r), size: FREE_SIZE }));
      if (opts.count !== false) bumpMerges();
    },
    [a, b, ratio, paid, merges, s, bumpMerges]
  );

  const applyRatio = useCallback(
    (value: number) => {
      const v = clamp(Math.round(value), 0, 100);
      setRatio(v);
      if (a && b && state === "done") {
        const data = blendPhotos(a, b, v, FREE_SIZE);
        if (data) {
          setResult(data);
          setStatus(formatString(s.blendReady, { ratio: v, size: FREE_SIZE }));
        }
      }
    },
    [a, b, state]
  );

  const reblendAfterPoints = useCallback(
    (nextA: Photo, nextB: Photo) => {
      if (state !== "done") return;
      const data = blendPhotos(nextA, nextB, ratio, FREE_SIZE);
      if (data) {
        setResult(data);
        setStatus(formatString(s.blendReady, { ratio, size: FREE_SIZE }));
      }
    },
    [ratio, state]
  );

  async function readFile(slot: "a" | "b", file: File) {
    const setErr = slot === "a" ? setErrA : setErrB;
    setErr("");
    if (file.size > MAX_FILE) {
      setErr(s.errorTooBig);
      return;
    }
    if (file.type && !file.type.startsWith("image/")) {
      setErr(s.errorBadFile);
      return;
    }
    const url = URL.createObjectURL(file);
    try {
      const photo = await loadImage(url, file.name);
      if (slot === "a") setA(photo);
      else setB(photo);
      setResult(null);
      setState("idle");
      setLimitHit(false);
      setErrorCode("");
      setStatus(s.startReady);
    } catch {
      URL.revokeObjectURL(url);
      setErr(s.errorBadFile);
    }
  }

  async function loadSample() {
    setErrA("");
    setErrB("");
    setErrorCode("");
    try {
      const sa = makeSample(0);
      const sb = makeSample(1);
      const [pa, pb] = await Promise.all([loadImage(sa.dataUrl, s.sampleA), loadImage(sb.dataUrl, s.sampleB)]);
      pa.points = sa.points.map((p) => ({ ...p }));
      pb.points = sb.points.map((p) => ({ ...p }));
      pa.sample = true;
      pb.sample = true;
      setA(pa);
      setB(pb);
      setRatio(50);
      setManual(false);
      await doBlend({ a: pa, b: pb, ratio: 50, count: false });
    } catch {
      setState("error");
      setErrorCode("errorDecode");
      setStatus(s.errorDecode);
    }
  }

  async function download() {
    if (!result) return;
    if (!paid && merges >= FREE_LIMITS.mergesPerMonth) {
      setLimitHit(true);
      return;
    }
    try {
      const size = FREE_SIZE;
      const c = document.createElement("canvas");
      c.width = size;
      c.height = size;
      const ctx = c.getContext("2d");
      if (!ctx) throw new Error("noctx");
      if (result.width === size) {
        ctx.putImageData(result, 0, 0);
      } else {
        const tmp = document.createElement("canvas");
        tmp.width = result.width;
        tmp.height = result.height;
        tmp.getContext("2d")?.putImageData(result, 0, 0);
        ctx.drawImage(tmp, 0, 0, size, size);
      }
      const blob = await new Promise<Blob | null>((res) => c.toBlob(res, "image/png"));
      if (!blob) throw new Error("noblob");
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "face-mashup-1024.png";
      link.setAttribute("data-shipsite-export", "");
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch {
      setState("error");
      setErrorCode("errorExport");
      setStatus(s.errorExport);
    }
  }

  const notReady = !a || !b;
  const primaryLabel = notReady ? s.startNotReady : state === "done" ? s.downloadPng : state === "working" ? s.startWorking : s.startReady;

  function onPrimary() {
    if (notReady) {
      const el = document.getElementById(!a ? "photo_a" : "photo_b") as HTMLInputElement | null;
      setStatus(!a ? s.needA : s.needB);
      if (el) {
        el.focus();
        el.click();
      }
      return;
    }
    if (state === "working") return;
    if (state === "done") {
      void download();
      return;
    }
    void doBlend();
  }

  function swapPhotos() {
    if (!a || !b) return;
    setA(b);
    setB(a);
    if (state === "done") {
      const data = blendPhotos(b, a, ratio, FREE_SIZE);
      if (data) {
        setResult(data);
        setStatus(formatString(s.blendReady, { ratio, size: FREE_SIZE }));
      }
    }
  }

  function resetBlend() {
    setA(null);
    setB(null);
    setResult(null);
    setState("idle");
    setErrorCode("");
    setLimitHit(false);
    setManual(false);
    setRatio(50);
    setStatus(s.startNotReady);
  }

  function setPoint(which: "a" | "b", index: number, x: number, y: number) {
    const target = which === "a" ? a : b;
    if (!target) return;
    const points = target.points.map((p, i) => (i === index ? { x, y } : p));
    const next = { ...target, points };
    const nextA = which === "a" ? next : a!;
    const nextB = which === "b" ? next : b!;
    if (which === "a") setA(next);
    else setB(next);
    reblendAfterPoints(nextA, nextB);
  }

  return (
    <div
      className={`fm-tool${state === "done" && result ? " has-result" : ""}`}
      data-tool="face-mashup-blend"
      data-capability="face-mashup-blend"
      data-operation="blend"
      data-state={state}
      data-error={errorCode || undefined}
      data-plan={plan}
    >
      <div className="fm-tool-panel">
        <div className="fm-drops">
          <PhotoDrop
            slot="a"
            photo={a}
            label={s.photoA}
            strings={s}
            onFile={(f) => void readFile("a", f)}
            onClear={() => {
              setA(null);
              setResult(null);
              setState("idle");
              setStatus(s.startNotReady);
            }}
            error={errA}
          />
          <PhotoDrop
            slot="b"
            photo={b}
            label={s.photoB}
            strings={s}
            onFile={(f) => void readFile("b", f)}
            onClear={() => {
              setB(null);
              setResult(null);
              setState("idle");
              setStatus(s.startNotReady);
            }}
            error={errB}
          />
        </div>

        <div className="fm-blend-row">
          <label className="fm-blend-label" htmlFor="fm-ratio">
            {s.blendLabel}
          </label>
          <div className="fm-blend-controls">
            <input
              id="fm-ratio"
              className="fm-slider"
              type="range"
              min={0}
              max={100}
              step={1}
              value={ratio}
              data-ratio=""
              data-tool-input="ratio"
              aria-valuetext={`${ratio}%`}
              onChange={(e) => applyRatio(Number(e.target.value))}
            />
            <output className="fm-ratio-output" data-ratio-value="" htmlFor="fm-ratio">
              {ratio}%
            </output>
          </div>
          <div className="fm-ratio-rail" aria-hidden="true">
            <span className="fm-ratio-rail-a" style={{ width: `${ratio}%` }} />
            <span className="fm-ratio-rail-seam" style={{ left: `${ratio}%` }} />
            <span className="fm-ratio-rail-b" />
          </div>
          <div className="fm-ratio-ends" aria-hidden="true">
            <span>{s.blendA}</span>
            <span>{s.blendB}</span>
          </div>
        </div>

        <div className="fm-actions">
          <button
            type="button"
            className={`fm-btn fm-primary fm-primary-action${notReady ? " is-not-ready" : ""}`}
            data-primary=""
            data-tool-primary=""
            aria-disabled={notReady ? "true" : undefined}
            aria-busy={state === "working" ? "true" : undefined}
            onClick={onPrimary}
          >
            {primaryLabel}
          </button>
          <button type="button" className="fm-text-btn fm-sample-btn" data-shipsite-sample="" onClick={() => void loadSample()}>
            {s.trySample}
          </button>
          <button
            type="button"
            className="fm-text-btn fm-align-btn"
            onClick={() => setManual((v) => !v)}
            aria-expanded={manual}
            aria-controls="fm-manual-panel"
          >
            {manual ? s.hideAlign : s.alignByHand}
          </button>
        </div>

        <p
          className={`fm-status${state === "error" || errorCode ? " is-error" : ""}`}
          data-tool-output=""
          role="status"
          aria-live="polite"
        >
          {status}
        </p>

        <details className="fm-more">
          <summary>{s.moreOptions}</summary>
          <div className="fm-more-actions">
            <button type="button" className="fm-btn fm-secondary" onClick={swapPhotos} disabled={!a || !b}>
              {s.swapPhotos}
            </button>
            <button type="button" className="fm-btn fm-secondary" onClick={resetBlend}>
              {s.resetBlend}
            </button>
          </div>
          <p className="fm-sample-note">{s.sampleNote}</p>
        </details>

        {manual && a && b ? (
          <div className="fm-manual" id="fm-manual-panel" data-manual-align="">
            <p className="fm-manual-hint">{s.alignManual}</p>
            <div className="fm-manual-grid">
              <figure className="fm-manual-fig">
                <LandmarkOverlay photo={a} onMove={(i, x, y) => setPoint("a", i, x, y)} />
                <figcaption>{s.photoA}</figcaption>
              </figure>
              <figure className="fm-manual-fig">
                <LandmarkOverlay photo={b} onMove={(i, x, y) => setPoint("b", i, x, y)} />
                <figcaption>{s.photoB}</figcaption>
              </figure>
            </div>
          </div>
        ) : null}
      </div>

      {state === "done" && result ? (
        <div className="fm-result" data-result="true" data-tool-result="true">
          <div className="fm-result-stage">
            <div className="fm-result-frame" style={{ ["--seam" as string]: `${ratio}%` }}>
              <canvas ref={canvasRef} className="fm-result-canvas" aria-label={s.resultLabel} />
              <span className="fm-result-seam" aria-hidden="true" />
            </div>
            <p className="fm-result-meta">
              {formatString(s.blendDoneLine, { ratio, size: FREE_SIZE })}
            </p>
            <div className="fm-result-actions">
              <button type="button" className="fm-btn fm-primary" data-export="" onClick={() => void download()}>
                {paid ? s.downloadHd : s.downloadPng}
              </button>
              <button type="button" className="fm-btn fm-secondary" onClick={resetBlend}>
                {s.startAgain}
              </button>
            </div>
          </div>
          {!paid && !limitHit ? (
            <div className="fm-result-offer">
              <OfferCard
                moment="export"
                offer={ENTRY_OFFER}
                title={s.offerResultTitle}
                bullets={[s.offerProBullet1, s.offerProBullet2, s.offerProBullet3]}
                workaround={s.offerFreeLimit}
              />
            </div>
          ) : null}
          {limitHit ? (
            <div className="fm-result-limit">
              <LimitCard
                offer={ENTRY_OFFER}
                title={formatString(s.limitTitle, { free: FREE_LIMITS.mergesPerMonth })}
                limit={{ free: FREE_LIMITS.mergesPerMonth, paid: PRO_LIMITS.mergesPerMonth, unit: "blends" }}
                freeLabel={s.planFree}
                paidLabel={s.planPro}
                workaround={s.limitWorkaround}
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {limitHit && !result ? (
        <div className="fm-result-limit">
          <LimitCard
            offer={ENTRY_OFFER}
            title={formatString(s.limitTitle, { free: FREE_LIMITS.mergesPerMonth })}
            limit={{ free: FREE_LIMITS.mergesPerMonth, paid: PRO_LIMITS.mergesPerMonth, unit: "blends" }}
            freeLabel={s.planFree}
            paidLabel={s.planPro}
            workaround={s.limitWorkaround}
          />
        </div>
      ) : null}
    </div>
  );
}

export default FaceMashupTool;

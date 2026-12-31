"use client";

import { useEffect } from "react";
import { siteConfig } from "@/lib/site-config";

type AnalyticsTags = {
  ga4?: string;
  clarity?: string;
  gtm?: string;
  cloudflare?: string;
  plausible?: { src?: string; domain?: string } | null;
};

type GlobalWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
};

function appendScript(src: string, setup?: (script: HTMLScriptElement) => void, id?: string): void {
  if (document.querySelector(`script[data-shipsite-analytics="${id ?? src}"]`)) return;
  if (document.querySelector(`script[src="${src}"]`)) return;
  const script = document.createElement("script");
  script.async = true;
  script.src = src;
  script.setAttribute("data-shipsite-analytics", id ?? src);
  setup?.(script);
  document.head.appendChild(script);
}

/**
 * Loads the owner's analytics tags (lib/site-config.json `analyticsTags`) on
 * production builds only. Renders nothing.
 */
export default function AnalyticsLoader() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    const tags = (siteConfig as unknown as { analyticsTags?: AnalyticsTags | null }).analyticsTags;
    if (!tags || typeof tags !== "object") return;
    const w = window as GlobalWindow;

    // Google Tag Manager
    if (typeof tags.gtm === "string" && tags.gtm) {
      w.dataLayer = w.dataLayer || [];
      w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      appendScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(tags.gtm)}`, undefined, "gtm");
    }

    // Google Analytics 4
    if (typeof tags.ga4 === "string" && tags.ga4) {
      w.dataLayer = w.dataLayer || [];
      w.gtag = function gtag() {
        // eslint-disable-next-line prefer-rest-params
        w.dataLayer!.push(arguments);
      };
      w.gtag("js", new Date());
      w.gtag("config", tags.ga4);
      appendScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tags.ga4)}`, undefined, "ga4");
    }

    // Microsoft Clarity
    if (typeof tags.clarity === "string" && tags.clarity) {
      if (!w.clarity) {
        const clarity = function clarity() {
          // eslint-disable-next-line prefer-rest-params
          (clarity.q = clarity.q || []).push(arguments);
        } as ((...args: unknown[]) => void) & { q?: unknown[] };
        clarity.q = clarity.q || [];
        w.clarity = clarity;
      }
      appendScript(`https://www.clarity.ms/tag/${encodeURIComponent(tags.clarity)}`, undefined, "clarity");
    }

    // Cloudflare Web Analytics
    if (typeof tags.cloudflare === "string" && tags.cloudflare) {
      appendScript(
        "https://static.cloudflareinsights.com/beacon.min.js",
        (script) => script.setAttribute("data-cf-beacon", JSON.stringify({ token: tags.cloudflare })),
        "cloudflare",
      );
    }

    // Plausible
    const plausibleSrc = tags.plausible?.src;
    const plausibleDomain = tags.plausible?.domain;
    if (typeof plausibleSrc === "string" && plausibleSrc && typeof plausibleDomain === "string" && plausibleDomain) {
      let valid = false;
      try {
        valid = new URL(plausibleSrc).protocol === "https:";
      } catch {
        valid = false;
      }
      if (valid) {
        appendScript(
          plausibleSrc,
          (script) => script.setAttribute("data-domain", plausibleDomain),
          "plausible",
        );
      }
    }
  }, []);

  return null;
}

"use client";

import React from "react";
import content from "@/content/how-to-merge-two-faces-in-photoshop.json";
import siteConfig from "@/lib/site-config.json";
import type { SiteConfig } from "@/lib/site-config";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import {
  ContentSections,
  FaqList,
  PageHero,
  type ContentSection,
  type FaqEntry,
} from "./SectionBlocks";

const cfg = siteConfig as SiteConfig;
const ROUTE = "/how-to-merge-two-faces-in-photoshop/";
const data = content as unknown as {
  h1?: string;
  heroText?: string;
  ctas?: { label: string; href: string; primary?: boolean }[];
  sections?: ContentSection[];
  faq?: FaqEntry[];
};

export function PhotoshopGuidePage() {
  const s = uiStringsFor("en");
  const primary = data.ctas?.find((c) => c.primary) ?? data.ctas?.[0];
  return (
    <>
      <a className="ss-skip" href="#main">
        {s.skip}
      </a>
      <SiteHeader config={cfg} currentPath={ROUTE} />
      <main id="main" className="fm-main">
        <PageHero
          h1={data.h1 || "How to Merge Two Faces in Photoshop, Step by Step"}
          heroText={data.heroText}
          ctas={data.ctas}
        />
        <div className="fm-container">
          <ContentSections sections={data.sections || []} />
          <FaqList faq={data.faq || []} id="questions" />
          <section className="fm-section fm-closing" id="try-the-blend">
            <div className="fm-closing-band">
              <p className="fm-closing-text">
                No layers, no masks: load two photos in the browser tool, drag the slider to 50 and download the blend.
              </p>
              <a className="fm-btn fm-btn-primary" href={primary?.href || "/#tool"}>
                {primary?.label || "Try the 50% blend"}
              </a>
              <a className="fm-inline-link" href="/pricing/">
                See Pro plans
              </a>
            </div>
          </section>
        </div>
      </main>
      <SiteFooter config={cfg} />
    </>
  );
}

export default PhotoshopGuidePage;

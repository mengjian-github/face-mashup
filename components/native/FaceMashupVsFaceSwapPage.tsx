import React from "react";
import content from "@/content/face-mashup-vs-face-swap.json";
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
const ROUTE = "/face-mashup-vs-face-swap/";
const data = content as unknown as {
  h1?: string;
  heroText?: string;
  ctas?: { label: string; href: string; primary?: boolean }[];
  sections?: ContentSection[];
  faq?: FaqEntry[];
};

export function FaceMashupVsFaceSwapPage() {
  const s = uiStringsFor("en");
  const primary = data.ctas?.find((c) => c.primary) ?? data.ctas?.[0];
  const pricing = data.ctas?.find((c) => c.href === "/pricing/");
  return (
    <>
      <a className="ss-skip" href="#main">
        {s.skip}
      </a>
      <SiteHeader config={cfg} currentPath={ROUTE} />
      <main id="main" className="fm-main">
        <PageHero
          h1={data.h1 || "Face Mashup vs Face Swap: What Is the Difference?"}
          heroText={data.heroText}
          ctas={data.ctas}
        />
        <div className="fm-container">
          <ContentSections sections={data.sections || []} />
          <FaqList faq={data.faq || []} id="questions" />
          <section className="fm-section" id="related" aria-label="Related pages">
            <div className="fm-section-grid">
              <div className="fm-section-head">
                <h2 className="fm-section-title">Try it</h2>
              </div>
              <div className="fm-section-main">
                <ul className="fm-item-list">
                  <li className="fm-item">
                    <p className="fm-item-title">
                      <a className="fm-inline-link" href={primary?.href || "/#tool"}>
                        {primary?.label || "Blend two faces free"}
                      </a>
                    </p>
                    <p className="fm-item-body">
                      The face mashup tool on the home page: two photos, a 0–100% ratio slider,
                      and the blended face downloads straight from your browser.
                    </p>
                  </li>
                  <li className="fm-item">
                    <p className="fm-item-title">
                      <a className="fm-inline-link" href={pricing?.href || "/pricing/"}>
                        {pricing?.label || "Face Mashup Pricing"}
                      </a>
                    </p>
                    <p className="fm-item-body">
                      Free standard blends, and the HD export, batch and allowance plans when you need more.
                    </p>
                  </li>
                  <li className="fm-item">
                    <p className="fm-item-title">
                      <a className="fm-inline-link" href="/how-to-merge-two-faces-in-photoshop/">
                        How to Merge Two Faces in Photoshop, Step by Step
                      </a>
                    </p>
                    <p className="fm-item-body">
                      The manual route with layers, masks and full control — and where the seam goes wrong.
                    </p>
                  </li>
                </ul>
              </div>
            </div>
          </section>
          <section className="fm-section fm-closing" id="blend-now">
            <div className="fm-closing-band">
              <p className="fm-closing-text">
                Want the mashup, not the swap? Load two photos in the browser tool, drag the slider and download the blend.
              </p>
              <a className="fm-btn fm-btn-primary" href={primary?.href || "/#tool"}>
                {primary?.label || "Blend two faces free"}
              </a>
              <a className="fm-inline-link" href={pricing?.href || "/pricing/"}>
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

export default FaceMashupVsFaceSwapPage;

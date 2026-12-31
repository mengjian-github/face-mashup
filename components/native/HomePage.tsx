import React from "react";
import content from "@/content/home.json";
import siteConfig from "@/lib/site-config.json";
import type { SiteConfig } from "@/lib/site-config";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { FaceMashupTool } from "./FaceMashupTool";
import {
  ContentSections,
  FaqList,
  RichText,
  type ContentSection,
  type FaqEntry,
} from "./SectionBlocks";

const cfg = siteConfig as SiteConfig;
const data = content as unknown as {
  h1?: string;
  title?: string;
  heroText?: string;
  sections?: ContentSection[];
  faq?: FaqEntry[];
};

export function HomePage() {
  const s = uiStringsFor("en");
  return (
    <>
      <a className="ss-skip" href="#main">
        {s.skip}
      </a>
      <SiteHeader config={cfg} currentPath="/" />
      <main id="main" className="fm-main">
        <section className="fm-hero-field">
          <div className="fm-container fm-hero-inner">
            <h1 className="fm-title">{data.h1 || data.title || "Face Mashup"}</h1>
            <div id="tool" className="fm-tool-wrap">
              <FaceMashupTool strings={s} />
            </div>
            {data.heroText ? (
              <div className="fm-hero-answer">
                <RichText text={data.heroText} className="fm-lede" />
              </div>
            ) : null}
          </div>
        </section>
        <div className="fm-container fm-sections">
          <ContentSections sections={data.sections || []} />
          <FaqList faq={data.faq || []} />
          <section className="fm-section" id="related" aria-label="Related pages">
            <div className="fm-section-grid">
              <div className="fm-section-head">
                <h2 className="fm-section-title">Related</h2>
              </div>
              <div className="fm-section-main">
                <ul className="fm-item-list">
                  <li className="fm-item">
                    <p className="fm-item-title">
                      <a className="fm-inline-link" href="/how-to-merge-two-faces-in-photoshop/">
                        How to Merge Two Faces in Photoshop, Step by Step
                      </a>
                    </p>
                    <p className="fm-item-body">
                      Prefer layers and masks by hand? The Photoshop method, where the seam goes wrong, and how it
                      compares with the browser blend.
                    </p>
                  </li>
                  <li className="fm-item">
                    <p className="fm-item-title">
                      <a className="fm-inline-link" href="/pricing/">
                        Face Mashup Pricing
                      </a>
                    </p>
                    <p className="fm-item-body">
                      Free standard blends, and the HD export, batch and allowance plans when you need more.
                    </p>
                  </li>
                </ul>
              </div>
            </div>
          </section>
          <section className="fm-section fm-closing" id="blend-now">
            <div className="fm-closing-band">
              <p className="fm-closing-text">Free in your browser, no sign-up, and your photos never leave this device.</p>
              <a className="fm-btn fm-btn-primary" href="#tool">
                Blend two faces now
              </a>
            </div>
          </section>
        </div>
      </main>
      <SiteFooter config={cfg} />
    </>
  );
}

export default HomePage;

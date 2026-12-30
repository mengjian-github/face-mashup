import React from "react";
import siteConfig from "@/lib/site-config.json";
import type { SiteConfig } from "@/lib/site-config";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { ContentSections, FaqList, PageHero, type ContentSection, type FaqEntry } from "@/components/native/SectionBlocks";

export type LegalContent = {
  title?: string;
  description?: string;
  h1?: string;
  heroText?: string;
  ctas?: { label: string; href: string; primary?: boolean }[];
  sections?: ContentSection[];
  faq?: FaqEntry[];
};

/** Shared structure for the legal documents; each page composes its own hero + sections. */
export function LegalShell({
  config,
  currentPath,
  content,
  children,
  endAction,
}: {
  config: SiteConfig;
  currentPath: string;
  content: LegalContent;
  children?: React.ReactNode;
  endAction?: { label: string; href: string };
}) {
  const s = uiStringsFor("en");
  const cfg = config as SiteConfig;
  return (
    <>
      <a className="ss-skip" href="#main">
        {s.skip}
      </a>
      <SiteHeader config={cfg} currentPath={currentPath} />
      <main id="main" className="fm-main">
        <PageHero h1={content.h1 || content.title} heroText={content.heroText} ctas={content.ctas} />
        <div className="fm-container">
          <article className="fm-doc">
            {children}
            <ContentSections sections={content.sections || []} />
            <FaqList faq={content.faq || []} />
          </article>
          <section className="fm-section fm-closing">
            <div className="fm-container">
              <div className="fm-closing-band">
                <p className="fm-closing-text">{cfg.footerNote || ""}</p>
                <a className="fm-btn fm-btn-primary" href={endAction?.href || "/"}>
                  {endAction?.label || "Blend two faces now"}
                </a>
              </div>
            </div>
          </section>
        </div>
      </main>
      <SiteFooter config={cfg} />
    </>
  );
}

export const siteChromeConfig = siteConfig as SiteConfig;

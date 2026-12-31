import React from "react";
import content from "@/content/contact.json";
import siteConfig from "@/lib/site-config.json";
import type { SiteConfig } from "@/lib/site-config";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { ContentSections, PageHero, type ContentSection } from "./SectionBlocks";
import { ContactForm } from "./ContactForm";

const cfg = siteConfig as SiteConfig;
const data = content as unknown as {
  h1?: string;
  heroText?: string;
  ctas?: { label: string; href: string; primary?: boolean }[];
  sections?: ContentSection[];
};

export function ContactPage() {
  const s = uiStringsFor("en");
  return (
    <>
      <a className="ss-skip" href="#main">
        {s.skip}
      </a>
      <SiteHeader config={cfg} currentPath="/contact/" />
      <main id="main" className="fm-main">
        <PageHero h1={data.h1 || "Contact Face Mashup"} heroText={data.heroText} />
        <section className="fm-section fm-contact-section" id="message">
          <div className="fm-container">
            <div className="fm-contact-grid">
              <div className="fm-contact-intro">
                <h2 className="fm-section-title">Send a message</h2>
                <p className="fm-prose-p">
                  The form reaches the person who runs Face Mashup. Replies come by email, usually within two working days.
                </p>
              </div>
              <ContactForm />
            </div>
          </div>
        </section>
        <ContentSections sections={data.sections || []} />
        <section className="fm-section fm-closing">
          <div className="fm-container">
            <div className="fm-closing-band">
              <p className="fm-closing-text">Want to try the tool while you wait for a reply?</p>
              <a className="fm-btn fm-btn-primary" href="/#tool">
                Blend two faces now
              </a>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter config={cfg} />
    </>
  );
}

export default ContactPage;

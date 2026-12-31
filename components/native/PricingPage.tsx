"use client";

import React, { useState } from "react";
import content from "@/content/pricing.json";
import siteConfig from "@/lib/site-config.json";
import type { SiteConfig } from "@/lib/site-config";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import {
  ContentSections,
  FaqList,
  PageHero,
  RichText,
  type ContentSection,
  type FaqEntry,
} from "./SectionBlocks";
import { ANNUAL_PRICES, ENTRY_OFFER, TIERS, annualMonthlyEquivalent, formatUsd, type Billing } from "@/lib/pricing";

const cfg = siteConfig as SiteConfig;
const data = content as unknown as {
  h1?: string;
  heroText?: string;
  sections?: ContentSection[];
  faq?: FaqEntry[];
};

function checkoutHref(tierId: string): string {
  const intro = tierId === "pro" ? "&offer=pro-intro" : "";
  return `/api/pay/checkout?plan=${tierId}${intro}`;
}

function offerId(tierId: string): string {
  return tierId === "pro" ? "pro-intro" : tierId === "pro-annual" ? "pro-annual" : tierId;
}

function PlanCard({ tier, billing }: { tier: (typeof TIERS)[number]; billing: Billing }) {
  const annual = billing === "year" && tier.annualTierId;
  const tierId = annual ? tier.annualTierId! : tier.monthlyTierId || tier.id;
  const checkoutable = !!tier.monthlyTierId || tier.billing === "one-off";
  const yearly = annual ? ANNUAL_PRICES[tierId] : 0;

  return (
    <article className={`fm-plan${tier.highlighted ? " is-highlighted" : ""}`} data-tier={tier.id}>
      {tier.highlighted ? <p className="fm-plan-badge">Recommended</p> : null}
      <h3 className="fm-plan-name">{tier.name}</h3>
      <p className="fm-plan-tagline">{tier.tagline}</p>

      {tier.id === "free" ? (
        <div className="fm-plan-price">
          <p className="fm-price-big">$0</p>
          <p className="fm-price-note">free forever</p>
        </div>
      ) : annual ? (
        <div className="fm-plan-price">
          <p className="fm-price-big">
            {annualMonthlyEquivalent(yearly)}
            <span className="fm-price-period"> /mo</span>
          </p>
          <p className="fm-price-note">
            <span className="fm-price-strike">{formatUsd(tier.price)}/mo</span> · billed {formatUsd(yearly)}/year · {tier.saving}
          </p>
          <p className="fm-price-note">billed {formatUsd(yearly)} once a year</p>
        </div>
      ) : tier.introPrice ? (
        <div className="fm-plan-price">
          <p className="fm-price-big">
            {formatUsd(tier.introPrice)}
            <span className="fm-price-period"> first month</span>
          </p>
          <p className="fm-price-note">
            <span className="fm-price-strike">{formatUsd(tier.price)}</span> then {formatUsd(tier.regularMonthly || tier.price)}/month
          </p>
          <p className="fm-price-note">new customers only · cancel anytime</p>
        </div>
      ) : (
        <div className="fm-plan-price">
          <p className="fm-price-big">
            {formatUsd(tier.price)}
            <span className="fm-price-period">{tier.billing === "one-off" ? " one-time" : "/month"}</span>
          </p>
          <p className="fm-price-note">{tier.billing === "one-off" ? "no subscription" : "billed monthly · cancel anytime"}</p>
        </div>
      )}

      <ul className="fm-plan-benefits">
        {tier.benefits.map((b) => (
          <li key={b}>{b}</li>
        ))}
      </ul>

      {checkoutable ? (
        <a
          className={`fm-btn ${tier.highlighted ? "fm-btn-primary" : "fm-btn-secondary"} fm-plan-cta`}
          href={checkoutHref(tierId)}
          data-shipsite-checkout=""
          data-product={tierId}
          data-shipsite-cta=""
          data-shipsite-moment="page"
          data-shipsite-offer={offerId(tierId)}
          rel="nofollow"
        >
          {tier.id === "pro" && !annual ? ENTRY_OFFER.button : tier.cta}
        </a>
      ) : (
        <a className="fm-btn fm-btn-primary fm-plan-cta" href="/#tool">
          {tier.cta}
        </a>
      )}
      {checkoutable && !annual && tier.annualTierId && ANNUAL_PRICES[tier.annualTierId] > 0 && (
        <a
          className="fm-price-note"
          href={checkoutHref(tier.annualTierId)}
          data-shipsite-checkout=""
          data-product={tier.annualTierId}
          data-shipsite-cta=""
          data-shipsite-moment="page"
          data-shipsite-offer={offerId(tier.annualTierId)}
          rel="nofollow"
          style={{ display: "block", padding: "0.75rem 0", textAlign: "center", textDecoration: "underline" }}
        >
          Choose {tier.name} annual · {formatUsd(ANNUAL_PRICES[tier.annualTierId])}/year
        </a>
      )}
    </article>
  );
}

export function PricingPage() {
  const s = uiStringsFor("en");
  const [billing, setBilling] = useState<Billing>("month");

  return (
    <>
      <a className="ss-skip" href="#main">
        {s.skip}
      </a>
      <SiteHeader config={cfg} currentPath="/pricing/" />
      <main id="main" className="fm-main">
        <PageHero h1={data.h1 || "Pricing"} heroText={data.heroText} />
        <section className="fm-section fm-plans-section" id="plans">
          <div className="fm-container">
            <div className="fm-billing-toggle" role="group" aria-label="Billing period">
              <button
                type="button"
                className={`fm-toggle-btn${billing === "month" ? " is-active" : ""}`}
                aria-pressed={billing === "month"}
                onClick={() => setBilling("month")}
              >
                Monthly
              </button>
              <button
                type="button"
                className={`fm-toggle-btn${billing === "year" ? " is-active" : ""}`}
                aria-pressed={billing === "year"}
                onClick={() => setBilling("year")}
              >
                Annual
              </button>
            </div>
            <div className="fm-plans">
              {TIERS.map((tier) => (
                <PlanCard key={tier.id} tier={tier} billing={billing} />
              ))}
            </div>
            <p className="fm-plans-note">
              <a href="/api/pay/portal" rel="nofollow" style={{ textDecoration: "underline" }}>Manage or cancel subscription</a>
              <br />
              Prices in USD. Annual plans are billed once a year at the yearly price above and save against twelve monthly payments.
            </p>
          </div>
        </section>
        <div className="fm-container">
          <ContentSections sections={data.sections || []} skipIds={["plans", "plan-cards", "pricing-cards"]} />
          <FaqList faq={data.faq || []} id="questions" />
          <section className="fm-section fm-closing">
            <div className="fm-container">
              <div className="fm-closing-band">
                <p className="fm-closing-text">Start with the free tool, then upgrade when you need the full-size file.</p>
                <a className="fm-btn fm-btn-primary" href="/#tool">
                  Blend two faces now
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

export default PricingPage;

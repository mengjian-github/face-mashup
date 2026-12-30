// Pricing contract numbers (from the approved plan's pricing.md §6). Every
// price, limit and checkout link shown on the site comes from here.

export type Billing = "month" | "year";

export type PlanTier = {
  id: string;
  name: string;
  billing: Billing | "one-off" | "none";
  monthlyTierId?: string;
  annualTierId?: string;
  /** Regular price in USD for the billing period. */
  price: number;
  /** First-period intro price in USD (first-time buyers only). */
  introPrice?: number;
  /** Regular monthly price shown struck when introPrice exists. */
  regularMonthly?: number;
  /** Annual saving label derived from the contract ("save 30%"). */
  saving?: string;
  tagline: string;
  benefits: string[];
  cta: string;
  highlighted?: boolean;
};

export const TIERS: PlanTier[] = [
  {
    id: "free",
    name: "Free",
    billing: "none",
    price: 0,
    tagline: "The whole tool, free, in your browser.",
    benefits: [
      "Two photos or the built-in sample pair",
      "Auto-align plus manual landmark dragging",
      "Live 0–100% blend slider",
      "1024 px unwatermarked PNG download",
      "30 blends a month",
    ],
    cta: "Start blending free",
  },
  {
    id: "pro",
    name: "Pro",
    billing: "month",
    monthlyTierId: "pro",
    annualTierId: "pro-annual",
    price: 6.99,
    introPrice: 2.99,
    regularMonthly: 6.99,
    saving: "save 30%",
    tagline: "Full-resolution blends — sharp enough to print or post.",
    benefits: [
      "4096 px PNG export",
      "300 blends a month",
      "Batch export the same blend in 4 ratios",
      "Cancel anytime",
    ],
    cta: "Get Pro",
    highlighted: true,
  },
  {
    id: "studio",
    name: "Studio",
    billing: "month",
    monthlyTierId: "studio",
    annualTierId: "studio-annual",
    price: 14.99,
    saving: "save 34%",
    tagline: "Blend a whole set of pairs in one run, commercially.",
    benefits: [
      "Everything in Pro",
      "1,000 blends a month",
      "400 batch exports",
      "9 ratios per blend",
      "20-pair batch runs",
      "Commercial-use licence",
    ],
    cta: "Get Studio",
  },
  {
    id: "hd-pack",
    name: "10 HD Exports",
    billing: "one-off",
    price: 4.99,
    tagline: "Ten full-resolution exports, no subscription.",
    benefits: [
      "10 exports at 4096 px",
      "Use them on any blend",
      "No recurring charge",
    ],
    cta: "Buy 10 HD exports",
  },
];

export const ANNUAL_PRICES: Record<string, number> = {
  "pro-annual": 59,
  "studio-annual": 119,
};

export const FREE_LIMITS = {
  mergesPerMonth: 30,
  maxExportPx: 1024,
};

export const PRO_LIMITS = {
  mergesPerMonth: 300,
  maxExportPx: 4096,
};

/** The entry offer, from the pricing contract (Pro at $2.99 first month). */
export const ENTRY_OFFER = {
  id: "pro-intro",
  tierId: "pro",
  button: "Get Pro — $2.99 first month",
  terms: "then $6.99/month · cancel anytime",
  href: "/api/pay/checkout?plan=pro&offer=pro-intro",
};

export const STUDIO_OFFER = {
  id: "studio",
  tierId: "studio",
  button: "Get Studio — $14.99/month",
  terms: "cancel anytime",
  href: "/api/pay/checkout?plan=studio",
};

export function billingLabel(period: Billing): string {
  return period === "year" ? "Annual" : "Monthly";
}

export function formatUsd(n: number): string {
  return "$" + (Number.isInteger(n) ? String(n) : n.toFixed(2));
}

/** The monthly-equivalent of an annual price, shown as "$X.XX/mo". */
export function annualMonthlyEquivalent(yearly: number): string {
  return "$" + (yearly / 12).toFixed(2) + "/mo";
}

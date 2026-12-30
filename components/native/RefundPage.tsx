import React from "react";
import content from "@/content/refund.json";
import { LegalShell, siteChromeConfig } from "./LegalPage";
import type { LegalContent } from "./LegalPage";

export function RefundPage() {
  return (
    <LegalShell
      config={siteChromeConfig}
      currentPath="/refund/"
      content={content as unknown as LegalContent}
      endAction={{ label: "Blend two faces now", href: "/#tool" }}
    />
  );
}

export default RefundPage;

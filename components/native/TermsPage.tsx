import React from "react";
import content from "@/content/terms.json";
import { LegalShell, siteChromeConfig } from "./LegalPage";
import type { LegalContent } from "./LegalPage";

export function TermsPage() {
  return (
    <LegalShell
      config={siteChromeConfig}
      currentPath="/terms/"
      content={content as unknown as LegalContent}
      endAction={{ label: "Blend two faces now", href: "/#tool" }}
    />
  );
}

export default TermsPage;

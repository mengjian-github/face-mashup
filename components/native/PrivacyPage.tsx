import React from "react";
import content from "@/content/privacy.json";
import { LegalShell, siteChromeConfig } from "./LegalPage";
import type { LegalContent } from "./LegalPage";

export function PrivacyPage() {
  return (
    <LegalShell
      config={siteChromeConfig}
      currentPath="/privacy/"
      content={content as unknown as LegalContent}
      endAction={{ label: "Blend two faces now", href: "/#tool" }}
    />
  );
}

export default PrivacyPage;

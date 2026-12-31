import React from "react";
import content from "@/content/cookies.json";
import { LegalShell, siteChromeConfig } from "./LegalPage";
import type { LegalContent } from "./LegalPage";

export function CookiesPage() {
  return (
    <LegalShell
      config={siteChromeConfig}
      currentPath="/cookies/"
      content={content as unknown as LegalContent}
      endAction={{ label: "Blend two faces now", href: "/#tool" }}
    />
  );
}

export default CookiesPage;

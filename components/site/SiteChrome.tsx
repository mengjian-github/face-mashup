"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { SiteConfig } from "@/lib/site-config";
import { AccountArea } from "@/components/AccountArea";
import { uiStringsFor } from "@/lib/ui-strings";

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/" || pathname === "";
  const base = href.replace(/\/$/, "");
  return pathname === base || pathname === href || pathname.startsWith(base + "/");
}

function BrandMark({ config }: { config: SiteConfig }) {
  return (
    <a href="/" className="site-brand" aria-label={config.brandName}>
      {config.brandLogo ? (
        <img className="brand-logo" src={config.brandLogo} alt="" width={34} height={34} />
      ) : null}
      <span className="site-brand-name">{config.brandName}</span>
    </a>
  );
}

export function SiteHeader({
  config,
  currentPath,
}: {
  config: SiteConfig;
  currentPath?: string;
}) {
  const s = uiStringsFor("en");
  const pathname = usePathname() || "/";
  const path = currentPath || pathname;
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="site-header" data-chrome="site">
      <div className="site-header-inner">
        <BrandMark config={config} />
        <nav className="site-nav" aria-label={s.navLabel}>
          {config.nav.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="site-nav-link"
              aria-current={isActive(path, item.href) ? "page" : undefined}
            >
              {item.label}
            </a>
          ))}
        </nav>
        <div className="site-header-right">
          <div className="site-header-account">
            <AccountArea />
          </div>
          <button
            type="button"
            className="site-menu-button"
            aria-expanded={open}
            aria-controls="site-mobile-menu"
            aria-label={open ? s.closeMenu : s.menu}
            onClick={() => setOpen((v) => !v)}
          >
            <span className="site-menu-bar" aria-hidden="true" />
            <span className="site-menu-bar" aria-hidden="true" />
            <span className="site-menu-bar" aria-hidden="true" />
            <span className="site-menu-text">{open ? s.closeMenu : s.menu}</span>
          </button>
        </div>
      </div>
      {open ? (
        <div id="site-mobile-menu" className="site-drawer" role="dialog" aria-label={s.menu}>
          <nav className="site-drawer-nav" aria-label={s.navLabel}>
            {config.nav.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="site-drawer-link"
                aria-current={isActive(path, item.href) ? "page" : undefined}
                onClick={() => setOpen(false)}
              >
                {item.label}
              </a>
            ))}
            {(config.footerGroups ?? [])
              .flatMap((g) => g.links)
              .filter((link, i, arr) => arr.findIndex((x) => x.href === link.href) === i)
              .map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="site-drawer-link site-drawer-link-sub"
                  onClick={() => setOpen(false)}
                >
                  {item.label}
                </a>
              ))}
          </nav>
          <div className="site-drawer-account">
            <AccountArea layout="list" />
          </div>
        </div>
      ) : null}
    </header>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  const year = new Date().getFullYear();
  return (
    <footer className="site-footer" data-chrome="site">
      <div className="site-footer-inner">
        <div className="site-footer-brand">
          <BrandMark config={config} />
          {config.footerNote ? <p className="site-footer-note">{config.footerNote}</p> : null}
        </div>
        <div className="site-footer-groups">
          {(config.footerGroups ?? []).map((group) => (
            <div key={group.title} className="site-footer-group">
              <h2 className="site-footer-title">{group.title}</h2>
              <ul className="site-footer-list">
                {group.links.map((link) => (
                  <li key={link.href}>
                    <a href={link.href} className="site-footer-link">
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="site-footer-base">
        <span>
          © {year} {config.brandName}
        </span>
        <a href="https://shipsite.ai" className="site-footer-link" rel="noopener" target="_blank">
          Made with ShipSite
        </a>
      </div>
    </footer>
  );
}

export default function SiteChrome({
  config,
  currentPath,
  children,
}: {
  config: SiteConfig;
  currentPath?: string;
  children?: React.ReactNode;
}) {
  return (
    <>
      <SiteHeader config={config} currentPath={currentPath} />
      {children}
      <SiteFooter config={config} />
    </>
  );
}

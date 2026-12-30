import React from "react";

export type ContentItem = { title?: string; body?: string; text?: string; label?: string };
export type ContentSection = {
  id?: string;
  title?: string;
  body?: string | string[];
  items?: ContentItem[];
  steps?: ContentItem[];
  table?: {
    headers?: string[];
    columns?: string[];
    rows?: (string | number | { label?: string; value?: string }[])[][];
    caption?: string;
  };
  image?: { src?: string; alt?: string; caption?: string };
  lastCheckedAt?: string;
  note?: string;
};

/** Render inline markdown links and bold in a copy string. */
export function RichText({ text, className }: { text: string; className?: string }) {
  const parts = text.split(/(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*)/g).filter(Boolean);
  return (
    <p className={className}>
      {parts.map((part, i) => {
        const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
        if (link) {
          return (
            <a key={i} href={link[2]} className="fm-inline-link">
              {link[1]}
            </a>
          );
        }
        const bold = /^\*\*([^*]+)\*\*$/.exec(part);
        if (bold) return <strong key={i}>{bold[1]}</strong>;
        return <React.Fragment key={i}>{part}</React.Fragment>;
      })}
    </p>
  );
}

export function SectionBody({ body }: { body?: string | string[] }) {
  if (!body) return null;
  const paras = Array.isArray(body) ? body : body.split(/\n{2,}/).filter((p) => p.trim());
  return (
    <>
      {paras.map((p, i) => (
        <RichText key={i} text={p} className="fm-prose-p" />
      ))}
    </>
  );
}

function ItemList({ items, numbered }: { items: ContentItem[]; numbered?: boolean }) {
  const Tag = numbered ? "ol" : "ul";
  return (
    <Tag className={numbered ? "fm-steps" : "fm-item-list"}>
      {items.map((item, i) => (
        <li key={i} className="fm-item">
          {item.title ? (
            <p className="fm-item-title">
              {numbered ? <span className="fm-step-num">{i + 1}</span> : null}
              {item.title}
            </p>
          ) : null}
          {item.body || item.text ? <RichText text={(item.body || item.text) as string} className="fm-item-body" /> : null}
        </li>
      ))}
    </Tag>
  );
}

function cellText(c: unknown): string {
  if (Array.isArray(c)) return c.map((x) => cellText(x)).join(" ");
  if (c && typeof c === "object") {
    const o = c as { value?: unknown; label?: unknown };
    return String(o.value ?? o.label ?? "");
  }
  return String(c ?? "");
}

function ContentTable({ table }: { table: NonNullable<ContentSection["table"]> }) {
  const headers = table.headers || table.columns || [];
  const rows = table.rows || [];
  return (
    <div className="ss-scroll fm-table-wrap">
      <table className="fm-table">
        {table.caption ? <caption>{table.caption}</caption> : null}
        <thead>
          <tr>
            {headers.map((h, i) => (
              <th key={i} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((rawRow, ri) => {
            const row: unknown[] = Array.isArray(rawRow)
              ? rawRow
              : rawRow && typeof rawRow === "object" && Array.isArray((rawRow as { cells?: unknown[] }).cells)
                ? ((rawRow as { cells: unknown[] }).cells)
                : [rawRow];
            return (
            <tr key={ri}>
              {row.map((cell, ci) => {
                const value = cellText(cell as unknown);
                return ci === 0 ? (
                  <th key={ci} scope="row" data-label={headers[ci] || ""}>
                    {value}
                  </th>
                ) : (
                  <td key={ci} data-label={headers[ci] || ""}>
                    {value}
                  </td>
                );
              })}
            </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Render one approved content section (title, body, items, steps, table, image). */
export function ContentSectionBlock({ section }: { section: ContentSection }) {
  const hasBody = !!(section.body && (Array.isArray(section.body) ? section.body.length : section.body.trim()));
  const hasItems = !!section.items?.length;
  const hasSteps = !!section.steps?.length;
  const hasTable = !!section.table && !!section.table.rows?.length;
  const hasImage = !!section.image?.src;
  return (
    <section id={section.id} className="fm-section" data-section={section.id}>
      <div className="fm-section-grid">
        <div className="fm-section-head">
          {section.title ? <h2 className="fm-section-title">{section.title}</h2> : null}
        </div>
        <div className="fm-section-main">
          {hasBody ? <SectionBody body={section.body} /> : null}
          {hasSteps ? <ItemList items={section.steps!} numbered /> : null}
          {hasItems ? <ItemList items={section.items!} /> : null}
          {hasTable ? <ContentTable table={section.table!} /> : null}
          {hasImage ? (
            <figure className="fm-figure">
              <img src={section.image!.src} alt={section.image!.alt || ""} loading="lazy" width={720} height={480} />
              {section.image!.caption ? <figcaption>{section.image!.caption}</figcaption> : null}
            </figure>
          ) : null}
          {section.lastCheckedAt ? (
            <p className="fm-fineprint">
              Last checked <time dateTime={section.lastCheckedAt}>{section.lastCheckedAt}</time>
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}

export function ContentSections({
  sections,
  skipIds,
}: {
  sections: ContentSection[];
  skipIds?: string[];
}) {
  const skip = new Set(skipIds || []);
  return (
    <>
      {sections
        .filter((s) => !s.id || !skip.has(s.id))
        .map((s, i) => (
          <ContentSectionBlock key={s.id || i} section={s} />
        ))}
    </>
  );
}

export type FaqEntry = { question: string; answer: string };

export function FaqList({ faq, id = "faq" }: { faq: FaqEntry[]; id?: string }) {
  if (!faq?.length) return null;
  return (
    <section className="fm-section" id={id}>
      <div className="fm-section-grid">
        <div className="fm-section-head">
          <h2 className="fm-section-title">Questions</h2>
        </div>
        <div className="fm-section-main">
          <div className="fm-faq">
            {faq.map((entry, i) => (
              <details key={i} className="fm-faq-item">
                <summary className="fm-faq-q">{entry.question}</summary>
                <div className="fm-faq-a">
                  <RichText text={entry.answer} className="fm-prose-p" />
                </div>
              </details>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export function PageHero({
  h1,
  heroText,
  ctas,
}: {
  h1?: string;
  heroText?: string;
  ctas?: { label: string; href: string; primary?: boolean }[];
}) {
  return (
    <section className="fm-page-hero">
      <div className="fm-container">
        <h1 className="fm-title">{h1}</h1>
        {heroText ? <RichText text={heroText} className="fm-lede" /> : null}
        {ctas?.length ? (
          <div className="fm-hero-actions">
            {ctas.map((cta, i) => (
              <a
                key={i}
                href={cta.href}
                className={cta.primary ? "fm-btn fm-btn-primary" : "fm-btn fm-btn-secondary"}
                data-shipsite-cta={cta.primary ? "" : undefined}
              >
                {cta.label}
              </a>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}

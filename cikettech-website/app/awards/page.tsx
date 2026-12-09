import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "../components/site-chrome";
import { resolveMediaUrl } from "../lib/api";
import { apiGet } from "../lib/server-content";
import { getLocale } from "../lib/locale";
import { formatDate } from "../lib/format-date";

const words = {
  en: {
    home: "Home", crumb: "Awards", title: "Awards & Recognition",
    intro: "Industry recognition for CIKETTECH's engineering and sustainability work.",
    view: "View Award", none: "No awards are published yet.",
  },
  am: {
    home: "መነሻ", crumb: "ሽልማቶች", title: "ሽልማቶች እና እውቅናዎች",
    intro: "CIKETTECH በምህንድስና እና በዘላቂነት ሥራው ያገኛቸው የኢንዱስትሪ እውቅናዎች።",
    view: "ሽልማቱን ይመልከቱ", none: "እስካሁን የታተሙ ሽልማቶች የሉም።",
  },
};

export const metadata: Metadata = {
  title: "Awards | CIKETTECH",
  description: "Recognition CIKETTECH has received for engineering and sustainability.",
};

type AwardSummary = { id: string; name: string; org: string; image?: string; date: string; description?: string };

export default async function AwardsPage() {
  const [awards, locale] = await Promise.all([apiGet<AwardSummary[]>("/api/awards"), getLocale()]);
  const w = words[locale];

  return (
    <main>
      <SiteHeader active="" />

      <section className="products-page-hero">
        <p>
          <Link href="/">{w.home}</Link> / <span>{w.crumb}</span>
        </p>
        <h1>{w.title}</h1>
        <div>{w.intro}</div>
      </section>

      <section className="catalog-section" aria-label={w.crumb}>
        <div className="catalog-grid">
          {awards.map((award) => (
            <article className="catalog-card" key={award.id}>
              {award.image && (
                <div className="catalog-image">
                  <Image
                    src={resolveMediaUrl(award.image)}
                    alt={award.name}
                    fill
                    style={{ objectFit: "cover" }}
                    sizes="(max-width: 768px) 100vw, 50vw"
                    unoptimized={award.image.includes("wikimedia.org")}
                  />
                </div>
              )}
              <div className="catalog-content">
                <p className="legal-updated">
                  {award.org} &bull; {formatDate(award.date, locale)}
                </p>
                <h2>{award.name}</h2>
                {award.description && <p>{award.description}</p>}
                <div className="catalog-actions">
                  <Link className="primary-button compact" href={`/awards/${award.id}`}>
                    {w.view}
                  </Link>
                </div>
              </div>
            </article>
          ))}
          {awards.length === 0 && <p>{w.none}</p>}
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}

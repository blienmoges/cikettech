import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "../components/site-chrome";
import { apiGet } from "../lib/server-content";
import { resolveMediaUrl } from "../lib/api";
import { getLocale } from "../lib/locale";
import { t } from "../lib/i18n";

const words = {
  en: {
    title: "Smart Products for Everyday Operations",
    intro: "Discover smart electronic products designed and manufactured in Ethiopia for parking, workplaces, schools, and facility operations.",
    catalog: "Product catalog",
    ctaTitle: "Find the Right Product for Your Needs",
    ctaBody: "Tell us about your organization and requirements. Our team can help you explore the product options and discuss next steps.",
    ctaButton: "Contact CIKETTECH",
    support: "Contact support",
  },
  am: {
    title: "ለዕለት ተዕለት ሥራ ብልህ ምርቶች",
    intro: "በኢትዮጵያ ውስጥ ለመኪና ማቆሚያ፣ ለሥራ ቦታዎች፣ ለትምህርት ቤቶች እና ለተቋማት አስተዳደር የተነደፉ እና የተመረቱ ብልህ የኤሌክትሮኒክስ ምርቶችን ያግኙ።",
    catalog: "የምርት ካታሎግ",
    ctaTitle: "ለፍላጎትዎ ትክክለኛውን ምርት ያግኙ",
    ctaBody: "ስለ ድርጅትዎ እና ስለ ፍላጎቶችዎ ይንገሩን። ቡድናችን የምርት አማራጮችን እንዲመለከቱ እና ቀጣይ እርምጃዎችን እንዲወያዩ ሊረዳዎ ይችላል።",
    ctaButton: "CIKETTECHን ያግኙ",
    support: "ድጋፍ ያግኙ",
  },
};

export const metadata: Metadata = {
  title: "Products | CIKETTECH",
  description:
    "Explore CIKETTECH smart electronic products for parking access, staff attendance, school schedules, and day counting.",
};

type ProductSummary = {
  slug: string;
  name: string;
  summary: string;
  image: string;
};

function SupportIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 7V5.8C8 4.2 9.4 3 11 3h2c1.7 0 3 1.2 3 2.8V7h2.2c1 0 1.8.8 1.8 1.8v7.4c0 1-.8 1.8-1.8 1.8H5.8c-1 0-1.8-.8-1.8-1.8V8.8C4 7.8 4.8 7 5.8 7H8Zm2 0h4V5.8c0-.5-.4-.8-1-.8h-2c-.6 0-1 .3-1 .8V7Zm-3 4.2V14h3v-2.8H7Zm7 0V14h3v-2.8h-3Zm-3.8 5.3h3.6v-1.7h-3.6v1.7Z" />
    </svg>
  );
}

export default async function ProductsPage() {
  const [products, locale] = await Promise.all([apiGet<ProductSummary[]>("/api/products"), getLocale()]);
  const w = words[locale];

  return (
    <main>
      <SiteHeader active="Products" />

      <section className="products-page-hero">
        <p>
          <Link href="/">{t(locale, "home")}</Link> / <span>{t(locale, "products")}</span>
        </p>
        <h1>{w.title}</h1>
        <div>{w.intro}</div>
      </section>

      <section className="catalog-section" aria-label={w.catalog}>
        <div className="catalog-grid">
          {products.map((product) => {
            const href = `/products/${product.slug}`;
            return (
              <article className="catalog-card" key={product.slug}>
                <div className="catalog-image">
                  <Image
                    src={resolveMediaUrl(product.image)}
                    alt={product.name}
                    fill
                    style={{ objectFit: "contain" }}
                    sizes="(max-width: 768px) 100vw, 50vw"
                    // Admin-added products may use any image host; skip the
                    // optimizer for remote URLs so an unlisted host can't break the page.
                    unoptimized={/^https?:\/\//.test(resolveMediaUrl(product.image))}
                  />
                </div>
                <div className="catalog-content">
                  <h2>{product.name}</h2>
                  <p>{product.summary}</p>
                  <div className="catalog-actions">
                    <Link className="primary-button compact" href={href}>
                      {t(locale, "viewDetails")}
                    </Link>
                    <Link className="text-action" href={`${href}#quote`}>
                      {t(locale, "requestAQuote")}
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="products-cta">
        <h2>{w.ctaTitle}</h2>
        <p>{w.ctaBody}</p>
        <Link className="primary-button" href="/contact">
          {w.ctaButton}
        </Link>
      </section>

      <SiteFooter />

      <Link
        className="support-fab"
        href="/contact"
        aria-label={w.support}
      >
        <SupportIcon />
      </Link>
    </main>
  );
}

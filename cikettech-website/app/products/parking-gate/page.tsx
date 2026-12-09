import Image from "next/image";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "../../components/site-chrome";
import QuoteForm from "../QuoteForm";
import { resolveMediaUrl } from "../../lib/api";
import { apiGet, getTranslations } from "../../lib/server-content";
import { getLocale } from "../../lib/locale";
import { t } from "../../lib/i18n";

export const metadata = {
  title: "AI Smart Parking Gate System | CIKETTECH",
  description:
    "Explore CIKETTECH's AI Smart Parking Gate System for organized vehicle entry, coordinated gate control, and parking access records. Designed for business and institutional facilities.",
};

type ProductDetail = {
  name: string;
  tagline?: string | null;
  description: string;
  heroImage: string;
  features: { title: string; description: string }[];
  applications: { title: string; description: string }[];
  benefits: { title: string; description: string }[];
  gallery: string[];
  specs: { label: string; value: string }[];
};

export default async function ParkingGatePage() {
  const [product, locale, translations] = await Promise.all([
    apiGet<ProductDetail>("/api/products/parking-gate"),
    getLocale(),
    getTranslations(),
  ]);
  const gallery = [...new Set(product.gallery)];

  return (
    <main>
      <SiteHeader active="Products" />

      <section className="product-hero">
        <div className="product-hero-copy">
          {product.tagline && <p className="eyebrow">{product.tagline}</p>}
          <h1>{product.name}</h1>
          <p>{product.description}</p>
          <div className="hero-actions">
            <Link className="primary-button" href="/contact">
              {t(locale, "requestAQuote", translations)}
            </Link>
            <Link className="secondary-button" href="#specs">
              {t(locale, "technicalSpecs", translations)}
            </Link>
          </div>
        </div>

        <div className="product-hero-image">
          <Image
            src={resolveMediaUrl(product.heroImage)}
            alt={product.name}
            fill
            style={{ objectFit: "contain" }}
            sizes="(max-width: 900px) 100vw, 640px"
            unoptimized={product.heroImage.includes("wikimedia.org")}
            priority
          />
        </div>
      </section>

      <section className="capabilities-section">
        <div className="section-heading">
          <h2>{locale === "am" ? "ለተደራጀ የመኪና ማቆሚያ መግቢያ የተነደፈ" : "Designed for a More Organized Parking Entry"}</h2>
        </div>

        <div className="capabilities-grid">
          {product.features.map((f) => (
            <article className="cap-card" key={f.title}>
              <div className="cap-icon" />
              <h3>{f.title}</h3>
              <p>{f.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="features-section">
        <div className="section-heading">
          <h2>{t(locale, "idealApplicationsBenefits", translations)}</h2>
        </div>

        <div
          className="capabilities-grid"
          style={{ gridTemplateColumns: "1fr 1fr" }}
        >
          <div>
            {product.applications.map((a) => (
              <article className="cap-card" key={a.title}>
                <h4>{a.title}</h4>
                <p>{a.description}</p>
              </article>
            ))}
          </div>

          <div>
            {product.benefits.map((b) => (
              <article className="cap-card" key={b.title}>
                <h4>{b.title}</h4>
                <p>{b.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="gallery-section">
        <div className="section-heading">
          <h2>{t(locale, "productGallery", translations)}</h2>
        </div>
        <div
          className={`gallery-grid${gallery.length < 2 ? " gallery-grid-single" : ""}`}
        >
          <div className="gallery-large">
            <Image
              src={resolveMediaUrl(gallery[0])}
              alt={`${product.name} gallery photo 1`}
              fill
              style={{ objectFit: "contain" }}
              sizes="(max-width: 900px) 100vw, 640px"
              unoptimized={gallery[0].includes("wikimedia.org")}
            />
          </div>
          {gallery.length > 1 && (
            <div>
              {gallery.slice(1).map((src, i) => (
                <div key={src} className="gallery-small">
                  <Image
                    src={resolveMediaUrl(src)}
                    alt={`${product.name} gallery photo ${i + 2}`}
                    fill
                    style={{ objectFit: "contain" }}
                    sizes="360px"
                    unoptimized={src.includes("wikimedia.org")}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section id="specs" className="specs-section">
        <div className="section-heading">
          <h2>{t(locale, "technicalSpecifications", translations)}</h2>
        </div>
        <div className="specs-table">
          {Array.from({ length: Math.ceil(product.specs.length / 2) }).map(
            (_, rowIdx) => {
              const left = product.specs[rowIdx * 2];
              const right = product.specs[rowIdx * 2 + 1];
              return (
                <div className="spec-row" key={left.label}>
                  <div>{left.label}</div>
                  <div>{left.value}</div>
                  {right && (
                    <>
                      <div>{right.label}</div>
                      <div>{right.value}</div>
                    </>
                  )}
                </div>
              );
            },
          )}
        </div>
      </section>

      <section id="quote" className="quote-section">
        <div className="section-heading">
          <h2>{t(locale, "requestAQuote", translations)}</h2>
          <p>
            {locale === "am" ? "ስለ መግቢያዎ፣ የመኪና ማቆሚያ አቀማመጥዎ እና የመዳረሻ ፍላጎቶችዎ ይንገሩን። ቡድናችን ለተቋምዎ የሚስማማ አደረጃጀት እንዲገመግሙ ሊረዳዎ ይችላል።" : "Tell us about your entrance, parking layout, and access requirements. Our team can help you assess a suitable setup for your facility."}
          </p>
        </div>
        <div className="quote-card-wrapper">
          <QuoteForm defaultProduct={product.name} locale={locale} />
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}

import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader } from "../../components/site-chrome";
import { resolveMediaUrl } from "../../lib/api";
import { apiGet } from "../../lib/server-content";
import QuoteForm from "../QuoteForm";
import { getLocale } from "../../lib/locale";

const words = {
  en: {
    products: "Products", quote: "Request a Quote", contact: "Contact Us", features: "Key Features", benefits: "Benefits",
    quoteIntro: (name: string) => `Tell us how you plan to use the ${name}, and our team will follow up with details and pricing.`,
  },
  am: {
    products: "ምርቶች", quote: "ዋጋ ይጠይቁ", contact: "ያግኙን", features: "ዋና ገጽታዎች", benefits: "ጥቅሞች",
    quoteIntro: (name: string) => `${name}ን እንዴት ለመጠቀም እንዳሰቡ ይንገሩን፤ ቡድናችን ዝርዝር መረጃ እና ዋጋ ይዞ ያገኝዎታል።`,
  },
};

/**
 * Page for products created in Admin → Products and set to Published.
 * The four flagship products keep their own hand-built pages (sibling
 * folders), which take precedence over this dynamic route.
 */
type ProductDetail = {
  slug: string;
  name: string;
  summary: string;
  description: string;
  heroImage: string;
  features: { title: string; description: string }[];
  benefits: { title: string; description: string }[];
};

async function loadProduct(slug: string): Promise<ProductDetail | null> {
  try {
    return await apiGet<ProductDetail>(`/api/products/${encodeURIComponent(slug)}`);
  } catch {
    return null; // 404 (unknown or unpublished) or backend unavailable
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const product = await loadProduct(slug);
  return product
    ? { title: `${product.name} | CIKETTECH`, description: product.summary }
    : { title: "Product not found | CIKETTECH" };
}

export default async function ManagedProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [product, locale] = await Promise.all([loadProduct(slug), getLocale()]);
  if (!product) notFound();
  const w = words[locale];

  const image = resolveMediaUrl(product.heroImage);
  const remoteImage = /^https?:\/\//.test(image);

  return (
    <main className="theme-blue">
      <SiteHeader active="Products" />

      <section className="product-hero">
        <div className="product-hero-copy">
          <p className="eyebrow">
            <Link href="/products">{w.products}</Link> / {product.name}
          </p>
          <h1>{product.name}</h1>
          <p>{product.description}</p>
          <div className="hero-actions">
            <Link className="primary-button" href="#quote">
              {w.quote}
            </Link>
            <Link className="secondary-button" href="/contact">
              {w.contact}
            </Link>
          </div>
        </div>
        <div className="product-hero-image">
          <Image
            src={image}
            alt={product.name}
            fill
            style={{ objectFit: "contain" }}
            sizes="(max-width: 900px) 100vw, 640px"
            unoptimized={remoteImage}
            priority
          />
        </div>
      </section>

      {(product.features.length > 0 || product.benefits.length > 0) && (
        <section className="features-section">
          <div className="capabilities-grid" style={{ gridTemplateColumns: "1fr 1fr" }}>
            {product.features.length > 0 && (
              <div>
                <div className="section-heading"><h2>{w.features}</h2></div>
                {product.features.map((feature) => (
                  <article className="cap-card" key={feature.title}>
                    <h4>{feature.title}</h4>
                    {feature.description && <p>{feature.description}</p>}
                  </article>
                ))}
              </div>
            )}
            {product.benefits.length > 0 && (
              <div>
                <div className="section-heading"><h2>{w.benefits}</h2></div>
                {product.benefits.map((benefit) => (
                  <article className="cap-card" key={benefit.title}>
                    <h4>{benefit.title}</h4>
                    {benefit.description && <p>{benefit.description}</p>}
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      <section id="quote" className="quote-section">
        <div className="section-heading">
          <h2>{w.quote}</h2>
          <p>{w.quoteIntro(product.name)}</p>
        </div>
        <div className="quote-card-wrapper">
          <QuoteForm defaultProduct={product.name} locale={locale} />
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}

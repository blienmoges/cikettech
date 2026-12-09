import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader } from "../../components/site-chrome";
import { getServerApiBase, resolveMediaUrl } from "../../lib/api";
import { getLocale } from "../../lib/locale";
import { formatDate } from "../../lib/format-date";

const words = {
  en: { home: "Home", awards: "Awards", back: "Back to Awards" },
  am: { home: "መነሻ", awards: "ሽልማቶች", back: "ወደ ሽልማቶች ይመለሱ" },
};

type Award = {
  id: string;
  name: string;
  org: string;
  image?: string;
  date: string;
  description?: string;
};

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const res = await fetch(`${getServerApiBase()}/api/awards/${encodeURIComponent(id)}?lang=${await getLocale()}`, { cache: "no-store" });
  if (!res.ok) return { title: "Awards | CIKETTECH" };
  const award: Award = await res.json();
  return { title: `${award.name} | CIKETTECH Awards`, description: award.description || award.org };
}

export default async function AwardDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const locale = await getLocale();
  const w = words[locale];
  const res = await fetch(`${getServerApiBase()}/api/awards/${encodeURIComponent(id)}?lang=${locale}`, { cache: "no-store" });
  if (!res.ok) notFound();
  const award: Award = await res.json();

  return (
    <main>
      <SiteHeader active="" />

      <section className="products-page-hero">
        <p>
          <Link href="/">{w.home}</Link> / <Link href="/awards">{w.awards}</Link> / <span>{award.name}</span>
        </p>
        <h1>{award.name}</h1>
        <div>
          {award.org} &bull; {formatDate(award.date, locale)}
        </div>
      </section>

      {award.image && (
        <section className="legal-content">
          <div
            className="catalog-image"
            style={{ height: 360, borderRadius: 12, overflow: "hidden" }}
          >
            <Image
              src={resolveMediaUrl(award.image)}
              alt={award.name}
              fill
              style={{ objectFit: "cover" }}
              sizes="100vw"
              unoptimized={award.image.includes("wikimedia.org")}
            />
          </div>
        </section>
      )}

      <section className="legal-content">
        {award.description && <p>{award.description}</p>}
        <Link className="cyan-link" href="/awards">
          &larr; {w.back}
        </Link>
      </section>

      <SiteFooter />
    </main>
  );
}

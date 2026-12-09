import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader } from "../../components/site-chrome";
import { getServerApiBase, resolveMediaUrl } from "../../lib/api";
import { getLocale } from "../../lib/locale";
import { formatDate } from "../../lib/format-date";

const words = {
  en: { home: "Home", news: "News", published: "Published", back: "Back to News" },
  am: { home: "መነሻ", news: "ዜና", published: "የታተመበት ቀን፦", back: "ወደ ዜናዎች ይመለሱ" },
};

type NewsArticle = {
  id: string;
  title: string;
  summary: string;
  content: string;
  image?: string;
  date: string;
};

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const res = await fetch(`${getServerApiBase()}/api/news/${encodeURIComponent(id)}?lang=${await getLocale()}`, { cache: "no-store" });
  if (!res.ok) return { title: "News | CIKETTECH" };
  const article: NewsArticle = await res.json();
  return { title: `${article.title} | CIKETTECH News`, description: article.summary };
}

export default async function NewsArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const locale = await getLocale();
  const w = words[locale];
  const res = await fetch(`${getServerApiBase()}/api/news/${encodeURIComponent(id)}?lang=${locale}`, { cache: "no-store" });
  if (!res.ok) notFound();
  const article: NewsArticle = await res.json();

  return (
    <main>
      <SiteHeader active="" />

      <section className="products-page-hero">
        <p>
          <Link href="/">{w.home}</Link> / <Link href="/news">{w.news}</Link> / <span>{article.title}</span>
        </p>
        <h1>{article.title}</h1>
        <div>{article.summary}</div>
      </section>

      {article.image && (
        <section className="legal-content">
          <div
            className="catalog-image"
            style={{ height: 360, borderRadius: 12, overflow: "hidden" }}
          >
            <Image
              src={resolveMediaUrl(article.image)}
              alt={article.title}
              fill
              style={{ objectFit: "cover" }}
              sizes="100vw"
              unoptimized={article.image.includes("wikimedia.org")}
            />
          </div>
        </section>
      )}

      <section className="legal-content">
        <p className="legal-updated">{w.published} {formatDate(article.date, locale)}</p>
        <p style={{ whiteSpace: "pre-line" }}>{article.content}</p>
        <Link className="cyan-link" href="/news">
          &larr; {w.back}
        </Link>
      </section>

      <SiteFooter />
    </main>
  );
}

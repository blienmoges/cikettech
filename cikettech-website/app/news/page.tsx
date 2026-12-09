import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "../components/site-chrome";
import { resolveMediaUrl } from "../lib/api";
import { apiGet } from "../lib/server-content";
import { getLocale } from "../lib/locale";
import { formatDate } from "../lib/format-date";

export const metadata: Metadata = {
  title: "News | CIKETTECH",
  description: "Announcements, press releases, and company updates from CIKETTECH.",
};

type NewsSummary = { id: string; title: string; summary: string; image?: string; date: string; category?: string; source?: string; url?: string; external?: boolean };

const content = {
  en: {
    home: "Home",
    crumb: "News",
    eyebrow: "The CIKETTECH briefing",
    heading: "Ideas, systems, and technology in motion.",
    summary: "Technology updates, product innovation, and engineering news from CIKETTECH, plus the stories shaping the wider industry.",
    insideEyebrow: "Inside CIKETTECH",
    insideHeading: "Latest from our newsroom",
    insideSummary: "Announcements, product progress, and practical notes from our engineering team.",
    readArticle: "Read article",
    noNews: "No CIKETTECH technology news has been published yet.",
    webEyebrow: "Around the web",
    webHeading: "Technology news worth your time",
    webSummary: "External headlines are linked to their original publishers.",
    originalStory: "Original story",
    noExternal: "No external technology headlines are available right now.",
  },
  am: {
    home: "መነሻ",
    crumb: "ዜና",
    eyebrow: "የCIKETTECH ዜና መግለጫ",
    heading: "ሐሳቦች፣ ሥርዓቶች እና ቴክኖሎጂ በእንቅስቃሴ ላይ።",
    summary: "ከCIKETTECH የቴክኖሎጂ ዝማኔዎች፣ የምርት ፈጠራ እና የምህንድስና ዜናዎች፤ እንዲሁም ሰፊውን ኢንዱስትሪ የሚቀርጹ ታሪኮች።",
    insideEyebrow: "ከCIKETTECH ውስጥ",
    insideHeading: "ከዜና ክፍላችን የቅርብ ጊዜ",
    insideSummary: "ማስታወቂያዎች፣ የምርት ሂደት እና ከምህንድስና ቡድናችን ተግባራዊ ማስታወሻዎች።",
    readArticle: "ጽሑፉን ያንብቡ",
    noNews: "እስካሁን የታተመ የCIKETTECH የቴክኖሎጂ ዜና የለም።",
    webEyebrow: "ከድረ-ገጾች",
    webHeading: "ሊያነቧቸው የሚገቡ የቴክኖሎጂ ዜናዎች",
    webSummary: "የውጭ ዜና ርዕሶች ወደ መጀመሪያ አሳታሚዎቻቸው ይወስዳሉ። እነዚህ ዜናዎች በእንግሊዝኛ ናቸው።",
    originalStory: "ዋናውን ዜና ያንብቡ",
    noExternal: "በአሁኑ ጊዜ የውጭ የቴክኖሎጂ ዜና ርዕሶች የሉም።",
  },
};

export default async function NewsPage() {
  const [news, locale] = await Promise.all([
    apiGet<{ admin: NewsSummary[]; external: NewsSummary[] }>("/api/news?category=Technology&includeExternal=true"),
    getLocale(),
  ]);
  const c = content[locale];

  return (
    <main>
      <SiteHeader active="" />

      <section className="news-hero">
        <p>
          <Link href="/">{c.home}</Link> / <span>{c.crumb}</span>
        </p>
        <div className="news-hero-grid">
          <div>
            <p className="news-eyebrow">{c.eyebrow}</p>
            <h1>{c.heading}</h1>
          </div>
          <p className="news-hero-summary">{c.summary}</p>
        </div>
      </section>

      <section className="news-section news-section-featured" aria-label={c.insideHeading}>
        <div className="news-section-heading">
          <div><p className="news-eyebrow">{c.insideEyebrow}</p><h2>{c.insideHeading}</h2></div>
          <p>{c.insideSummary}</p>
        </div>
        <div className="news-grid">
          {news.admin.map((article) => (
            <article className="news-card" key={article.id}>
              {article.image && (
                <div className="news-card-image">
                  <Image
                    src={resolveMediaUrl(article.image)}
                    alt={article.title}
                    fill
                    style={{ objectFit: "cover" }}
                    sizes="(max-width: 768px) 100vw, 50vw"
                    unoptimized={article.image.includes("wikimedia.org")}
                  />
                </div>
              )}
              <div className="news-card-content">
                <p className="news-meta">{formatDate(article.date, locale)}{article.category ? ` · ${article.category}` : ""}</p>
                <h2>{article.title}</h2>
                <p>{article.summary}</p>
                <Link className="news-link" href={`/news/${article.id}`}>{c.readArticle} <span aria-hidden="true">&#8594;</span></Link>
              </div>
            </article>
          ))}
          {news.admin.length === 0 && <p>{c.noNews}</p>}
        </div>
      </section>

      <section className="news-section news-section-external" aria-label={c.webHeading}>
        <div className="news-section-heading">
          <div><p className="news-eyebrow">{c.webEyebrow}</p><h2>{c.webHeading}</h2></div>
          <p>{c.webSummary}</p>
        </div>
        <div className="external-news-list">
          {news.external.map((article) => (
            <article className="external-news-item" key={article.id} lang="en">
              <div><p className="news-meta">{article.source} · {formatDate(article.date, locale)}</p><h3>{article.title}</h3><p>{article.summary}</p></div>
              <a className="news-link" href={article.url} target="_blank" rel="noreferrer">{c.originalStory} <span aria-hidden="true">&#8599;</span></a>
            </article>
          ))}
          {news.external.length === 0 && <p>{c.noExternal}</p>}
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}

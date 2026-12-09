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
    home: "Home", crumb: "Projects", title: "Our Projects",
    intro: "Real-world deployments where CIKETTECH systems are already at work.",
    updated: "Updated", view: "View Project", none: "No projects are published yet.",
  },
  am: {
    home: "መነሻ", crumb: "ፕሮጀክቶች", title: "ፕሮጀክቶቻችን",
    intro: "የCIKETTECH ሥርዓቶች አሁን በሥራ ላይ ያሉባቸው ተጨባጭ ትግበራዎች።",
    updated: "የተሻሻለው፦", view: "ፕሮጀክቱን ይመልከቱ", none: "እስካሁን የታተሙ ፕሮጀክቶች የሉም።",
  },
};

export const metadata: Metadata = {
  title: "Projects | CIKETTECH",
  description: "Deployments and initiatives CIKETTECH has delivered across East Africa.",
};

type ProjectSummary = { id: string; title: string; summary: string; image?: string; updated: string };

export default async function ProjectsPage() {
  const [projects, locale] = await Promise.all([apiGet<ProjectSummary[]>("/api/projects"), getLocale()]);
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
          {projects.map((project) => (
            <article className="catalog-card" key={project.id}>
              {project.image && (
                <div className="catalog-image">
                  <Image
                    src={resolveMediaUrl(project.image)}
                    alt={project.title}
                    fill
                    style={{ objectFit: "cover" }}
                    sizes="(max-width: 768px) 100vw, 50vw"
                    unoptimized={project.image.includes("wikimedia.org")}
                  />
                </div>
              )}
              <div className="catalog-content">
                <p className="legal-updated">{w.updated} {formatDate(project.updated, locale)}</p>
                <h2>{project.title}</h2>
                <p>{project.summary}</p>
                <div className="catalog-actions">
                  <Link className="primary-button compact" href={`/projects/${project.id}`}>
                    {w.view}
                  </Link>
                </div>
              </div>
            </article>
          ))}
          {projects.length === 0 && <p>{w.none}</p>}
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}

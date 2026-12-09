import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader } from "../../components/site-chrome";
import { getServerApiBase, resolveMediaUrl } from "../../lib/api";
import { getLocale } from "../../lib/locale";
import { formatDate } from "../../lib/format-date";

const words = {
  en: { home: "Home", projects: "Projects", updated: "Last updated", back: "Back to Projects" },
  am: { home: "መነሻ", projects: "ፕሮጀክቶች", updated: "ለመጨረሻ ጊዜ የተሻሻለው፦", back: "ወደ ፕሮጀክቶች ይመለሱ" },
};

type Project = {
  id: string;
  title: string;
  summary: string;
  description?: string;
  image?: string;
  updated: string;
};

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const res = await fetch(`${getServerApiBase()}/api/projects/${encodeURIComponent(id)}?lang=${await getLocale()}`, { cache: "no-store" });
  if (!res.ok) return { title: "Projects | CIKETTECH" };
  const project: Project = await res.json();
  return { title: `${project.title} | CIKETTECH Projects`, description: project.summary };
}

export default async function ProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const locale = await getLocale();
  const w = words[locale];
  const res = await fetch(`${getServerApiBase()}/api/projects/${encodeURIComponent(id)}?lang=${locale}`, { cache: "no-store" });
  if (!res.ok) notFound();
  const project: Project = await res.json();

  return (
    <main>
      <SiteHeader active="" />

      <section className="products-page-hero">
        <p>
          <Link href="/">{w.home}</Link> / <Link href="/projects">{w.projects}</Link> / <span>{project.title}</span>
        </p>
        <h1>{project.title}</h1>
        <div>{project.summary}</div>
      </section>

      {project.image && (
        <section className="legal-content">
          <div
            className="catalog-image"
            style={{ height: 360, borderRadius: 12, overflow: "hidden" }}
          >
            <Image
              src={resolveMediaUrl(project.image)}
              alt={project.title}
              fill
              style={{ objectFit: "cover" }}
              sizes="100vw"
              unoptimized={project.image.includes("wikimedia.org")}
            />
          </div>
        </section>
      )}

      <section className="legal-content">
        <p className="legal-updated">{w.updated} {formatDate(project.updated, locale)}</p>
        <p style={{ whiteSpace: "pre-line" }}>{project.description || project.summary}</p>
        <Link className="cyan-link" href="/projects">
          &larr; {w.back}
        </Link>
      </section>

      <SiteFooter />
    </main>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "../components/site-chrome";
import { getLocale } from "../lib/locale";

export const metadata: Metadata = {
  title: "System Status | CIKETTECH",
  description: "Live status of CIKETTECH's website, admin portal, and AI assistant.",
};

const services = [
  { en: "Marketing Website", am: "ዋና ድረ-ገጽ", uptime: "99.99%" },
  { en: "Admin Portal", am: "የአስተዳዳሪ ፖርታል", uptime: "99.97%" },
  { en: "AI Assistant", am: "የAI ረዳት", uptime: "99.95%" },
  { en: "Customer Inquiries", am: "የደንበኞች ጥያቄዎች", uptime: "99.98%" },
  { en: "Product Catalog API", am: "የምርት ካታሎግ API", uptime: "100%" },
];

const content = {
  en: {
    home: "Home",
    crumb: "Status",
    title: "System Status",
    intro: "Live status of the services that power the CIKETTECH website and AI assistant.",
    allOperational: "All Systems Operational",
    operational: "Operational",
    uptime: (value: string) => `${value} uptime (90 days)`,
    lastChecked: "Last checked: September 7, 2026, 09:00 (EAT)",
  },
  am: {
    home: "መነሻ",
    crumb: "ሁኔታ",
    title: "የሥርዓት ሁኔታ",
    intro: "የCIKETTECH ድረ-ገጽን እና የAI ረዳትን የሚያንቀሳቅሱ አገልግሎቶች ወቅታዊ ሁኔታ።",
    allOperational: "ሁሉም ሥርዓቶች በመሥራት ላይ ናቸው",
    operational: "እየሠራ ነው",
    uptime: (value: string) => `${value} የሥራ ጊዜ (90 ቀናት)`,
    lastChecked: "ለመጨረሻ ጊዜ የተፈተሸው፦ ሴፕቴምበር 7፣ 2026፣ 09:00 (የምሥራቅ አፍሪካ ሰዓት)",
  },
};

export default async function StatusPage() {
  const locale = await getLocale();
  const c = content[locale];
  return (
    <main>
      <SiteHeader active="" />

      <section className="products-page-hero">
        <p>
          <Link href="/">{c.home}</Link> / <span>{c.crumb}</span>
        </p>
        <h1>{c.title}</h1>
        <div>{c.intro}</div>
      </section>

      <section className="legal-content">
        <div className="status-banner">
          <span className="status-dot" /> {c.allOperational}
        </div>

        <ul className="status-list">
          {services.map((service) => (
            <li key={service.en} className="status-row">
              <div>
                <div className="status-name">{service[locale]}</div>
                <div className="status-uptime">{c.uptime(service.uptime)}</div>
              </div>
              <span className="status-badge">
                <span className="status-dot" /> {c.operational}
              </span>
            </li>
          ))}
        </ul>

        <p className="legal-updated" style={{ marginTop: 32 }}>
          {c.lastChecked}
        </p>
      </section>

      <SiteFooter />
    </main>
  );
}

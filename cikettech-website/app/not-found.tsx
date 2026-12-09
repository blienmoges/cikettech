import Link from "next/link";
import { SiteFooter, SiteHeader } from "./components/site-chrome";
import { getLocale } from "./lib/locale";

const content = {
  en: {
    code: "404",
    title: "Page not found",
    body: "The page you are looking for doesn't exist or may have been moved.",
    home: "Go to the home page",
    products: "Browse products",
  },
  am: {
    code: "404",
    title: "ገጹ አልተገኘም",
    body: "የሚፈልጉት ገጽ የለም ወይም ወደ ሌላ ቦታ ተዛውሮ ሊሆን ይችላል።",
    home: "ወደ መነሻ ገጽ ይሂዱ",
    products: "ምርቶችን ይመልከቱ",
  },
};

export default async function NotFound() {
  const c = content[await getLocale()];
  return (
    <main>
      <SiteHeader active="" />
      <section className="products-page-hero">
        <p>{c.code}</p>
        <h1>{c.title}</h1>
        <div>{c.body}</div>
        <div className="hero-actions" style={{ marginTop: 24 }}>
          <Link className="primary-button" href="/">{c.home}</Link>
          <Link className="secondary-button" href="/products">{c.products}</Link>
        </div>
      </section>
      <SiteFooter />
    </main>
  );
}

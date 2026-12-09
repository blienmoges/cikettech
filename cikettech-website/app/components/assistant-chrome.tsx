import Link from "next/link";
import Image from "next/image";
import LangButton from "./LangButton";
import { t } from "../lib/i18n";
import type { Locale } from "../lib/locale";

const navItems = [
  { key: "home", href: "/" },
  { key: "products", href: "/products" },
  { key: "technology", href: "/technology" },
  { key: "innovation", href: "/innovation" },
  { key: "about", href: "/about" },
  { key: "contact", href: "/contact" },
] as const;

const extra = {
  en: { home: "CIKETTECH home", primary: "Primary navigation", settings: "Settings", help: "Help", tagline: "CIKETTECH AI. Built for precision." },
  am: { home: "የCIKETTECH መነሻ", primary: "ዋና ማውጫ", settings: "ቅንብሮች", help: "እገዛ", tagline: "CIKETTECH AI። ለትክክለኛነት የተሠራ።" },
};

function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 13.5a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.6-1h-.2a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.6-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3h.1a1.7 1.7 0 0 0 1-1.6v-.2a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9v.1a1.7 1.7 0 0 0 1.6 1h.2a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.6 1Z" />
    </svg>
  );
}

function HelpIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.3a2.5 2.5 0 1 1 3.7 2.2c-.9.5-1.2 1-1.2 2" />
      <circle cx="12" cy="16.8" r="0.2" fill="currentColor" />
    </svg>
  );
}

export function AssistantHeader({ locale = "en" }: { locale?: Locale }) {
  const x = extra[locale];
  return (
    <header className="assistant-header">
      <Link href="/" className="assistant-logo" aria-label={x.home}>
        <Image src="/CIKET1.PNG" alt="CIKETTECH" width={48} height={48} priority />
      </Link>
      <nav aria-label={x.primary}>
        {navItems.map((item) => (
          <Link key={item.key} href={item.href}>
            {t(locale, item.key)}
          </Link>
        ))}
      </nav>
      <div className="assistant-header-actions">
        <LangButton className="icon-btn" locale={locale} />
        <button className="icon-btn" aria-label={x.settings}>
          <GearIcon />
        </button>
        <button className="icon-btn" aria-label={x.help}>
          <HelpIcon />
        </button>
        <Link className="quote-button" href="/contact">
          {t(locale, "requestQuote")}
        </Link>
      </div>
    </header>
  );
}

export function AssistantFooter({ locale = "en" }: { locale?: Locale }) {
  return (
    <footer className="assistant-footer">
      <span>&copy; {new Date().getFullYear()} {extra[locale].tagline}</span>
      <nav>
        <Link href="/privacy">{t(locale, "privacyPolicy")}</Link>
        <Link href="/terms">{t(locale, "termsOfService")}</Link>
        <Link href="/security">{t(locale, "security")}</Link>
        <Link href="/status">{t(locale, "status")}</Link>
      </nav>
    </footer>
  );
}

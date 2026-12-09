import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "../components/site-chrome";
import { getLocale } from "../lib/locale";

export const metadata: Metadata = {
  title: "Terms of Service | CIKETTECH",
  description: "The terms that govern your use of the CIKETTECH website and services.",
};

// Amharic text: have a native speaker review before relying on it legally.
const content = {
  en: {
    home: "Home",
    title: "Terms of Service",
    intro: "The terms that govern your use of the CIKETTECH website and our products.",
    updated: "Last updated: September 7, 2026",
    sections: [
      {
        heading: "Acceptance of Terms",
        body: "By accessing or using the CIKETTECH website, you agree to be bound by these Terms of Service. If you do not agree with any part of these terms, please do not use our website.",
      },
      {
        heading: "Use of the Website",
        body: "You may use this website to learn about CIKETTECH products, request quotes, and contact our team. You agree not to misuse the website, attempt to gain unauthorized access to any part of it, or use it for any unlawful purpose.",
      },
      {
        heading: "Product Information & Quotes",
        body: "Product descriptions, specifications, and images on this website are provided for general informational purposes and are subject to change. Submitting a quote request does not constitute a binding order; final pricing and terms are confirmed directly with our sales team.",
      },
      {
        heading: "Intellectual Property",
        body: "All content on this website, including text, graphics, logos, and product designs, is the property of CIKETTECH or its licensors and is protected by applicable intellectual property laws. You may not reproduce or distribute this content without prior written permission.",
      },
      {
        heading: "Limitation of Liability",
        body: "CIKETTECH provides this website on an “as is” basis and makes no warranties, express or implied, regarding its accuracy or availability. To the fullest extent permitted by law, CIKETTECH shall not be liable for any indirect or consequential damages arising from your use of this website.",
      },
      {
        heading: "Changes to These Terms",
        body: "We may update these Terms of Service from time to time. Continued use of the website after changes are posted constitutes acceptance of the updated terms.",
      },
    ],
    contactHeading: "Contact Us",
    contactBefore: "Questions about these terms can be directed to our team via the ",
    contactLink: "Contact page",
    contactAfter: ".",
  },
  am: {
    home: "መነሻ",
    title: "የአገልግሎት ውል",
    intro: "የCIKETTECH ድረ-ገጽን እና ምርቶቻችንን አጠቃቀም የሚመሩ ውሎች።",
    updated: "ለመጨረሻ ጊዜ የተሻሻለው፦ ሴፕቴምበር 7፣ 2026",
    sections: [
      {
        heading: "ውሎቹን መቀበል",
        body: "የCIKETTECH ድረ-ገጽን በመጎብኘት ወይም በመጠቀም በእነዚህ የአገልግሎት ውሎች ለመገዛት ተስማምተዋል። በማንኛውም የውሎቹ ክፍል ካልተስማሙ እባክዎ ድረ-ገጻችንን አይጠቀሙ።",
      },
      {
        heading: "የድረ-ገጹ አጠቃቀም",
        body: "ይህንን ድረ-ገጽ ስለ CIKETTECH ምርቶች ለማወቅ፣ የዋጋ ጥያቄ ለማቅረብ እና ቡድናችንን ለማግኘት መጠቀም ይችላሉ። ድረ-ገጹን አላግባብ ላለመጠቀም፣ ወደ የትኛውም ክፍሉ ያለፈቃድ ለመግባት ላለመሞከር እና ለሕገ-ወጥ ዓላማ ላለመጠቀም ተስማምተዋል።",
      },
      {
        heading: "የምርት መረጃ እና የዋጋ ጥያቄዎች",
        body: "በዚህ ድረ-ገጽ ላይ ያሉ የምርት መግለጫዎች፣ ዝርዝር መግለጫዎች እና ምስሎች ለአጠቃላይ መረጃ የቀረቡ ሲሆኑ ሊለወጡ ይችላሉ። የዋጋ ጥያቄ ማቅረብ አስገዳጅ ትዕዛዝ አይደለም፤ የመጨረሻ ዋጋ እና ውሎች በቀጥታ ከሽያጭ ቡድናችን ጋር ይረጋገጣሉ።",
      },
      {
        heading: "የአእምሮ ንብረት",
        body: "በዚህ ድረ-ገጽ ላይ ያሉ ጽሑፎች፣ ግራፊክሶች፣ አርማዎች እና የምርት ዲዛይኖችን ጨምሮ ሁሉም ይዘቶች የCIKETTECH ወይም የፈቃድ ሰጪዎቹ ንብረት ሲሆኑ በሚመለከታቸው የአእምሮ ንብረት ሕጎች የተጠበቁ ናቸው። ያለቅድመ የጽሑፍ ፈቃድ ይህንን ይዘት ማባዛት ወይም ማሰራጨት አይችሉም።",
      },
      {
        heading: "የኃላፊነት ገደብ",
        body: "CIKETTECH ይህንን ድረ-ገጽ «እንዳለ» ያቀርባል፤ ስለ ትክክለኛነቱ ወይም ስለ መገኘቱ ግልጽም ሆነ የተዘዋዋሪ ዋስትና አይሰጥም። ሕጉ በሚፈቅደው ከፍተኛ መጠን CIKETTECH ድረ-ገጹን በመጠቀምዎ ምክንያት ለሚደርስ ቀጥተኛ ያልሆነ ወይም ተከታይ ጉዳት ተጠያቂ አይሆንም።",
      },
      {
        heading: "በእነዚህ ውሎች ላይ የሚደረጉ ለውጦች",
        body: "እነዚህን የአገልግሎት ውሎች ከጊዜ ወደ ጊዜ ልናሻሽል እንችላለን። ለውጦች ከታተሙ በኋላ ድረ-ገጹን መጠቀምዎን መቀጠል የተሻሻሉትን ውሎች እንደተቀበሉ ያሳያል።",
      },
    ],
    contactHeading: "ያግኙን",
    contactBefore: "ስለእነዚህ ውሎች ያሉዎትን ጥያቄዎች በ",
    contactLink: "የመገናኛ ገጻችን",
    contactAfter: " በኩል ለቡድናችን ማቅረብ ይችላሉ።",
  },
};

export default async function TermsPage() {
  const c = content[await getLocale()];
  return (
    <main>
      <SiteHeader active="" />

      <section className="products-page-hero">
        <p>
          <Link href="/">{c.home}</Link> / <span>{c.title}</span>
        </p>
        <h1>{c.title}</h1>
        <div>{c.intro}</div>
      </section>

      <section className="legal-content">
        <p className="legal-updated">{c.updated}</p>
        {c.sections.map((section) => (
          <div key={section.heading}>
            <h2>{section.heading}</h2>
            <p>{section.body}</p>
          </div>
        ))}

        <h2>{c.contactHeading}</h2>
        <p>
          {c.contactBefore}
          <Link href="/contact">{c.contactLink}</Link>
          {c.contactAfter}
        </p>
      </section>

      <SiteFooter />
    </main>
  );
}

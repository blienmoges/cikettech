import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "../components/site-chrome";
import { getLocale } from "../lib/locale";

export const metadata: Metadata = {
  title: "Privacy Policy | CIKETTECH",
  description: "How CIKETTECH collects, uses, and protects your information.",
};

// Amharic text: have a native speaker review before relying on it legally.
const content = {
  en: {
    home: "Home",
    title: "Privacy Policy",
    intro: "How we collect, use, and protect your information across the CIKETTECH website.",
    updated: "Last updated: September 7, 2026",
    sections: [
      {
        heading: "Information We Collect",
        body: "When you request a quote, submit a contact form, or reach out through our support channels, we collect information such as your name, email address, phone number, organization, and the details of your inquiry. We also collect basic analytics data about how visitors use our website, such as pages viewed and general location.",
      },
      {
        heading: "How We Use Your Information",
        list: [
          "To respond to quote requests, product inquiries, and support tickets.",
          "To improve our products, services, and website experience.",
          "To send updates about products or services you have expressed interest in.",
        ],
      },
      {
        heading: "How We Protect Your Information",
        body: "We apply reasonable technical and organizational measures to protect the personal information we hold from unauthorized access, alteration, disclosure, or destruction. Access to customer data within CIKETTECH is restricted to staff who need it to do their jobs.",
      },
      {
        heading: "Sharing of Information",
        body: "We do not sell your personal information. We may share information with trusted service providers who help us operate our business (such as hosting or email delivery), and only to the extent necessary for them to perform those services.",
      },
      {
        heading: "Your Choices",
        body: "You may contact us at any time to ask what information we hold about you, to request a correction, or to request that we delete it, subject to any legal or contractual obligations we may have to retain certain records.",
      },
    ],
    contactHeading: "Contact Us",
    contactBefore: "If you have questions about this Privacy Policy, please reach out through our ",
    contactLink: "Contact page",
    contactAfter: ".",
  },
  am: {
    home: "መነሻ",
    title: "የግላዊነት ፖሊሲ",
    intro: "በCIKETTECH ድረ-ገጽ ላይ መረጃዎን እንዴት እንደምንሰበስብ፣ እንደምንጠቀም እና እንደምንጠብቅ።",
    updated: "ለመጨረሻ ጊዜ የተሻሻለው፦ ሴፕቴምበር 7፣ 2026",
    sections: [
      {
        heading: "የምንሰበስበው መረጃ",
        body: "የዋጋ ጥያቄ ሲያቀርቡ፣ የመገናኛ ቅጽ ሲሞሉ ወይም በድጋፍ መስመሮቻችን ሲያገኙን እንደ ስምዎ፣ የኢሜይል አድራሻዎ፣ የስልክ ቁጥርዎ፣ ድርጅትዎ እና የጥያቄዎ ዝርዝር ያሉ መረጃዎችን እንሰበስባለን። በተጨማሪም ጎብኚዎች ድረ-ገጻችንን እንዴት እንደሚጠቀሙ የሚያሳዩ መሠረታዊ የትንታኔ መረጃዎችን (ለምሳሌ የታዩ ገጾች እና አጠቃላይ አካባቢ) እንሰበስባለን።",
      },
      {
        heading: "መረጃዎን እንዴት እንጠቀማለን",
        list: [
          "ለዋጋ ጥያቄዎች፣ ለምርት ጥያቄዎች እና ለድጋፍ ጥያቄዎች ምላሽ ለመስጠት።",
          "ምርቶቻችንን፣ አገልግሎቶቻችንን እና የድረ-ገጹን አጠቃቀም ለማሻሻል።",
          "ፍላጎት ስላሳዩባቸው ምርቶች ወይም አገልግሎቶች ወቅታዊ መረጃ ለመላክ።",
        ],
      },
      {
        heading: "መረጃዎን እንዴት እንጠብቃለን",
        body: "የያዝነውን የግል መረጃ ካልተፈቀደ መዳረሻ፣ ለውጥ፣ ይፋ መደረግ ወይም መጥፋት ለመጠበቅ ተገቢ የቴክኒክ እና የአሠራር እርምጃዎችን እንወስዳለን። በCIKETTECH ውስጥ የደንበኞች መረጃ የሚደርሰው ለሥራቸው ለሚያስፈልጋቸው ሠራተኞች ብቻ ነው።",
      },
      {
        heading: "መረጃን ለሌሎች ማጋራት",
        body: "የግል መረጃዎን አንሸጥም። ሥራችንን እንድናከናውን ለሚረዱን ታማኝ አገልግሎት ሰጪዎች (ለምሳሌ የድረ-ገጽ ማስተናገጃ ወይም የኢሜይል መላኪያ) መረጃ ልናጋራ እንችላለን፤ ይህም አገልግሎቱን ለመስጠት በሚያስፈልገው መጠን ብቻ ነው።",
      },
      {
        heading: "የእርስዎ ምርጫዎች",
        body: "ስለእርስዎ ምን መረጃ እንደያዝን ለመጠየቅ፣ እንዲስተካከል ወይም እንዲሰረዝ ለመጠየቅ በማንኛውም ጊዜ ሊያገኙን ይችላሉ፤ ይህም አንዳንድ መዝገቦችን እንድንይዝ በሚያስገድዱን የሕግ ወይም የውል ግዴታዎች ተገዢ ነው።",
      },
    ],
    contactHeading: "ያግኙን",
    contactBefore: "ስለዚህ የግላዊነት ፖሊሲ ጥያቄ ካለዎት በ",
    contactLink: "የመገናኛ ገጻችን",
    contactAfter: " በኩል ያግኙን።",
  },
};

export default async function PrivacyPage() {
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
            {"list" in section && section.list ? (
              <ul>{section.list.map((item) => <li key={item}>{item}</li>)}</ul>
            ) : (
              <p>{"body" in section ? section.body : null}</p>
            )}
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

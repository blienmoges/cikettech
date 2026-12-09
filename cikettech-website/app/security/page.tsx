import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "../components/site-chrome";
import { getLocale } from "../lib/locale";

export const metadata: Metadata = {
  title: "Security | CIKETTECH",
  description: "How CIKETTECH protects customer data and maintains a secure platform.",
};

const content = {
  en: {
    home: "Home",
    title: "Security",
    intro: "How we protect customer data across our website, products, and AI assistant.",
    infraHeading: "Infrastructure & Data Protection",
    infraBody: "CIKETTECH systems are hosted on reputable cloud infrastructure with encryption in transit for all traffic between your browser and our servers. Access to production systems and customer data is restricted to authorized personnel only.",
    adminHeading: "Account & Admin Access",
    adminBody: "Our admin portal is protected by authenticated login and is not indexed or linked from the public site. Administrative actions are scoped to authorized staff accounts.",
    disclosureHeading: "Responsible Disclosure",
    disclosureBefore: "If you believe you have found a security vulnerability in our website or products, we encourage you to report it to us responsibly through our ",
    contactLink: "Contact page",
    disclosureAfter: " so our team can investigate and address it promptly.",
    reviewHeading: "Ongoing Review",
    reviewBefore: "We periodically review our security practices as our products and infrastructure evolve. For more on how we handle personal data, see our ",
    privacyLink: "Privacy Policy",
    reviewAfter: ".",
  },
  am: {
    home: "መነሻ",
    title: "ደህንነት",
    intro: "በድረ-ገጻችን፣ በምርቶቻችን እና በAI ረዳታችን ላይ የደንበኞችን መረጃ እንዴት እንደምንጠብቅ።",
    infraHeading: "መሠረተ ልማት እና የመረጃ ጥበቃ",
    infraBody: "የCIKETTECH ሥርዓቶች በታመኑ የክላውድ መሠረተ ልማቶች ላይ የሚስተናገዱ ሲሆን በአሳሽዎ እና በሰርቨሮቻችን መካከል የሚተላለፉ ሁሉም መረጃዎች ተመስጥረው ይተላለፋሉ። ወደ ዋና ሥርዓቶች እና የደንበኞች መረጃ መድረስ የሚችሉት የተፈቀደላቸው ሠራተኞች ብቻ ናቸው።",
    adminHeading: "የመለያ እና የአስተዳዳሪ መዳረሻ",
    adminBody: "የአስተዳዳሪ ፖርታላችን በማረጋገጫ መግቢያ የተጠበቀ ሲሆን በሕዝብ ድረ-ገጹ ላይ አይገናኝም ወይም በፍለጋ ሞተሮች አይመዘገብም። የአስተዳደር ተግባራት ለተፈቀደላቸው የሠራተኛ መለያዎች ብቻ የተገደቡ ናቸው።",
    disclosureHeading: "ኃላፊነት የተሞላበት ሪፖርት",
    disclosureBefore: "በድረ-ገጻችን ወይም በምርቶቻችን ላይ የደህንነት ክፍተት አግኝተዋል ብለው ካመኑ ቡድናችን በፍጥነት እንዲመረምረው እና እንዲያስተካክለው በ",
    contactLink: "የመገናኛ ገጻችን",
    disclosureAfter: " በኩል በኃላፊነት እንዲያሳውቁን እናበረታታለን።",
    reviewHeading: "ቀጣይነት ያለው ግምገማ",
    reviewBefore: "ምርቶቻችን እና መሠረተ ልማታችን እየተሻሻሉ ሲሄዱ የደህንነት አሠራሮቻችንን በየጊዜው እንገመግማለን። የግል መረጃን እንዴት እንደምንይዝ ለማወቅ የእኛን ",
    privacyLink: "የግላዊነት ፖሊሲ",
    reviewAfter: " ይመልከቱ።",
  },
};

export default async function SecurityPage() {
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
        <h2>{c.infraHeading}</h2>
        <p>{c.infraBody}</p>

        <h2>{c.adminHeading}</h2>
        <p>{c.adminBody}</p>

        <h2>{c.disclosureHeading}</h2>
        <p>
          {c.disclosureBefore}
          <Link href="/contact">{c.contactLink}</Link>
          {c.disclosureAfter}
        </p>

        <h2>{c.reviewHeading}</h2>
        <p>
          {c.reviewBefore}
          <Link href="/privacy">{c.privacyLink}</Link>
          {c.reviewAfter}
        </p>
      </section>

      <SiteFooter />
    </main>
  );
}

import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import PerformanceMonitor from "./components/PerformanceMonitor";
import CustomerAssistant from "./components/CustomerAssistant";
import ThemeInit from "./components/ThemeInit";
import { getLocale } from "./lib/locale";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://cikettech.com";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "CIKETTECH | Intelligent Technology Made in Ethiopia",
  description:
    "CIKETTECH designs and manufactures intelligent electronic systems for modern infrastructure.",
  openGraph: {
    type: "website",
    siteName: "CIKETTECH",
    title: "CIKETTECH | Intelligent Technology Made in Ethiopia",
    description:
      "CIKETTECH designs and manufactures intelligent electronic systems for modern infrastructure.",
  },
  twitter: {
    card: "summary_large_image",
    title: "CIKETTECH | Intelligent Technology Made in Ethiopia",
    description:
      "CIKETTECH designs and manufactures intelligent electronic systems for modern infrastructure.",
  },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // The visitor's language choice (cookie set by the language selector).
  const locale = await getLocale();
  return (
    <html
      lang={locale}
      className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      suppressHydrationWarning
    >
      <body>
        <ThemeInit />
        <PerformanceMonitor />
        <CustomerAssistant locale={locale} />
        {children}
      </body>
    </html>
  );
}

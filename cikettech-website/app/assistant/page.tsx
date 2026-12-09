import { AssistantHeader, AssistantFooter } from "../components/assistant-chrome";
import AIWidget from "../components/ai-assistant";
import { getLocale } from "../lib/locale";

export const metadata = {
  title: "AI Assistant | CIKETTECH",
  description: "CIKETTECH Intelligent Support assistant UI",
};

export default async function AssistantPage() {
  const locale = await getLocale();
  return (
    <main className="assistant-page">
      <AssistantHeader locale={locale} />

      <section className="assistant-section">
        <AIWidget locale={locale} />
      </section>

      <AssistantFooter locale={locale} />
    </main>
  );
}

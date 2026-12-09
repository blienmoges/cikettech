"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import AIWidget, { BotIcon } from "./ai-assistant";

const labels = {
  en: { dialog: "CIKETTECH AI Assistant", open: "Open AI Assistant", close: "Close AI Assistant" },
  am: { dialog: "የCIKETTECH AI ረዳት", open: "የAI ረዳቱን ክፈት", close: "የAI ረዳቱን ዝጋ" },
};

export default function CustomerAssistant({ locale = "en" }: { locale?: "en" | "am" }) {
  const text = labels[locale];
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  if (pathname.startsWith("/admin") || pathname === "/assistant") return null;

  return (
    <div className="customer-assistant">
      {open && (
        <div className="customer-assistant-panel" role="dialog" aria-label={text.dialog}>
          <AIWidget compact locale={locale} onClose={() => setOpen(false)} />
        </div>
      )}
      <button
        type="button"
        className="customer-assistant-button"
        aria-label={open ? text.close : text.open}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <BotIcon />
      </button>
    </div>
  );
}
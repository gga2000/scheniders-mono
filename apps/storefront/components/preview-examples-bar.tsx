// Editor preview only: tells the merchant the products on the page are
// examples for their kind of shop, shown until they add their own. Shoppers
// never see it (the live routes never render example products).

import { PackageOpen } from "lucide-react";
import type { LocaleCode } from "@scheniders/shared";

const COPY: Record<"ar" | "en", string> = {
  ar: "هذي منتجات مثال حتى تشوف شكل متجرك. تختفي أول ما تضيف منتجك.",
  en: "These are example products so you can see your store. They go away when you add your own.",
};

export function PreviewExamplesBar({ locale }: { locale: LocaleCode }): React.ReactElement {
  const text = locale === "en" ? COPY.en : COPY.ar;
  return (
    <div
      role="note"
      data-preview-examples-bar=""
      lang={locale === "en" ? "en" : "ar"}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: "0.5rem",
        padding: "0.5rem 0.875rem",
        background: "#fef3c7",
        color: "#78350f",
        borderBottom: "1px solid #fde68a",
        fontFamily: "'IBM Plex Sans Arabic', system-ui, sans-serif",
        fontSize: "0.8125rem",
        lineHeight: 1.45,
        textAlign: "center",
      }}
    >
      <PackageOpen aria-hidden size={16} strokeWidth={2} style={{ flexShrink: 0 }} />
      <span>{text}</span>
    </div>
  );
}

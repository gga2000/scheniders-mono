// Editor preview only: tells the merchant the store is filled with example
// products for their kind of shop until it has 4 of its own, and that
// shoppers see them marked as examples (lib/example-products).

import { PackageOpen } from "lucide-react";
import type { LocaleCode } from "@scheniders/shared";

const COPY: Record<"ar" | "en", string> = {
  ar: "منتجات المثال تملي متجرك لحد ما يصير عندك ٤ منتجات. الزبون يشوفها مكتوب عليها «مثال» وما يكدر يطلبها.",
  en: "Example products fill your store until you have 4 of your own. Shoppers see them marked as examples and cannot order them.",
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

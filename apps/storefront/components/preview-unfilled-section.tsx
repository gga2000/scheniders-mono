// Editor canvas only: keeps the place of a section the merchant has not filled
// yet. Shoppers see nothing of such a section, so without this a section just
// added would seem not to have come. A tap opens its form.

import { SquarePen } from "lucide-react";
import type { LocaleCode } from "@scheniders/shared";
import { getSection } from "@scheniders/sections";

const COPY: Record<LocaleCode, string> = {
  ar: "بعده فارغ وما يشوفه الزبون. اضغط عليه وعبّيه.",
  en: "Still empty, so shoppers do not see it. Tap it to fill it in.",
  ku: "هێشتا بەتاڵە و کڕیار نایبینێت. کلیکی لێ بکە و پڕی بکەرەوە.",
};

export function PreviewUnfilledSection({ type, locale }: { type: string; locale: LocaleCode }): React.ReactElement {
  const name = getSection(type)?.name;
  return (
    <div
      data-unfilled=""
      lang={locale}
      className="hidden cursor-pointer flex-col items-center gap-1 text-center only:flex"
      style={{
        margin: "12px 16px",
        padding: "16px",
        borderRadius: 14,
        border: "1.5px dashed color-mix(in srgb, var(--bk-ink, #1a1a1a) 35%, transparent)",
        background: "color-mix(in srgb, var(--bk-ink, #1a1a1a) 4%, transparent)",
        color: "var(--bk-ink, #1a1a1a)",
        fontFamily: "'IBM Plex Sans Arabic', system-ui, sans-serif",
        lineHeight: 1.5,
      }}
    >
      <SquarePen aria-hidden size={18} strokeWidth={2} />
      <strong style={{ fontSize: 14 }}>{locale === "en" ? name?.en : (name?.ar ?? name?.en)}</strong>
      <span style={{ fontSize: 13 }}>{COPY[locale]}</span>
    </div>
  );
}

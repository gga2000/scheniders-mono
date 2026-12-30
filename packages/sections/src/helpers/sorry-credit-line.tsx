import type { I18nString, LocaleCode } from "@scheniders/shared";
import { formatPrice } from "./format";
import { MaterialIcon } from "./primitives";
import { readingRowClass, readingTextClass } from "./reading";
import type { SorryCredit } from "./use-sorry-credit";
import { cn } from "./utils";
import { useSay } from "./voice";

const LINES = {
  applies: {
    ar: "رصيدك {amount} انخصم من هذا الطلب",
    en: "Your {amount} credit came off this order",
    ku: "{amount} باڵانسەکەت لەم داواکارییە کەم کرایەوە",
  },
  waiting: {
    ar: "عندك رصيد {amount}. اكتب الرقم اللي وصلك عليه الرابط حتى ينخصم",
    en: "You have {amount} credit. Type the number that got the link to use it",
    ku: "{amount} باڵانست هەیە. ئەو ژمارەیە بنووسە کە بەستەرەکەی بۆ هات",
  },
} satisfies Record<string, I18nString>;

/** What the order forms say about a shopper's sorry credit (use-sorry-credit). */
export function SorryCreditLine({ credit, used, locale }: { credit: SorryCredit; used: number; locale: LocaleCode }) {
  const say = useSay(locale);
  const kind = used > 0 ? "applies" : credit.waiting > 0 ? "waiting" : null;
  if (!kind) return null;
  const amount = formatPrice(kind === "applies" ? used : credit.waiting, locale);
  return (
    <p
      role="status"
      data-sorry-credit={kind}
      className={cn("flex items-center gap-2 rounded-bk-input bg-bk-success/10 px-3 py-2.5 font-body text-sm font-bold text-bk-ink", readingRowClass(locale))}
    >
      <MaterialIcon name="redeem" className="shrink-0 text-xl text-bk-success" />
      <span className={readingTextClass(locale)}>{say(LINES[kind]).replace("{amount}", `\u2068${amount}\u2069`)}</span>
    </p>
  );
}

"use client";

import type { LocaleCode } from "@scheniders/shared";
import { cs } from "../cart_checkout.strings";
import { useVoice } from "../helpers/voice";

/** Takes the code off the cart, worded and drawn as a cart line's own «شيل». */
export function RemoveCode({ code, locale, busy, onRemove }: { code: string; locale: LocaleCode; busy: boolean; onRemove: () => void }) {
  const remove = useVoice()(cs("promoRemove", locale));
  return (
    <button
      type="button"
      onClick={onRemove}
      disabled={busy}
      aria-label={`${remove} ${code}`}
      className="-mx-3 -my-3 min-h-11 px-3 font-bk-body text-xs font-semibold text-bk-ink-soft underline-offset-2 hover:text-bk-ink hover:underline disabled:opacity-50"
    >
      {remove}
    </button>
  );
}

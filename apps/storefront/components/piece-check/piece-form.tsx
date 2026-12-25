import type { LocaleCode } from "@scheniders/shared";
import { pieceCheckString } from "@scheniders/sections/piece-check/strings";
import { PIECE_CODE_MAX } from "@/lib/piece-check";

/** The number on the box, typed. A plain form: it works before the page's scripts do. */
export function PieceForm({ action, locale, typed }: { action: string; locale: LocaleCode; typed?: string }) {
  const label = pieceCheckString("number", locale);
  return (
    <form action={action} method="get" className="mt-7 flex flex-col gap-3">
      <input
        name="n"
        required
        defaultValue={typed}
        maxLength={PIECE_CODE_MAX}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        placeholder={label}
        aria-label={label}
        className="h-14 rounded-2xl border border-[#1d1715]/20 bg-white px-4 text-center text-[19px] font-semibold tabular-nums outline-none placeholder:font-normal placeholder:text-[#a59b8c] focus:border-[#1d1715]"
      />
      <button type="submit" className="h-14 rounded-2xl bg-[#1d1715] text-[17px] font-semibold text-white">
        {pieceCheckString("check", locale)}
      </button>
    </form>
  );
}

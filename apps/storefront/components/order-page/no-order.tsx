import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "@scheniders/sections/helpers/primitives";
import { StoreLink } from "@scheniders/sections/helpers/store-context";
import { Said } from "@scheniders/sections/helpers/voice";
import { S } from "./strings";

/** This phone holds no order of this store (or its link ran out). */
export function NoOrder({ locale }: { locale: LocaleCode }) {
  return (
    <div className="mx-auto max-w-md px-4 py-bk-section text-center text-bk-ink">
      <MaterialIcon name="package_2" className="text-5xl text-bk-ink-faint" />
      <h1 className="mt-3 text-balance font-bk-display text-2xl font-black"><Said>{resolveI18n(S.none, locale)}</Said></h1>
      <p className="mt-2 text-pretty font-bk-body text-[15px] text-bk-ink-soft"><Said>{resolveI18n(S.noneBody, locale)}</Said></p>
      <StoreLink
        href="/track"
        className="mt-5 flex min-h-[52px] w-full items-center justify-center rounded-bk-input border-bk border-bk-divider bg-bk-surface px-4 font-bk-body text-[15px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus"
      >
        <Said>{resolveI18n(S.track, locale)}</Said>
      </StoreLink>
    </div>
  );
}

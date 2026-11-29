"use client";

// Client half of `kids_buy`: the buy panel with the visit's chosen age.

import type { LocaleCode, SizeChart } from "@scheniders/shared";
import { useKidsAge, useKidsAgeHydrated } from "./helpers/kids-age-store";
import type { KidsItem } from "./helpers/kids-items";
import { KidsPanel } from "./helpers/kids-panel.client";

export function KidsBuyClient({
  item,
  charts,
  wrapPrice,
  locale,
  showAges,
}: {
  item: KidsItem;
  charts: SizeChart[];
  wrapPrice: number | null;
  locale: LocaleCode;
  showAges: boolean;
}) {
  useKidsAgeHydrated();
  const age = useKidsAge((s) => s.age);
  return (
    <section data-kids-buy className="mx-auto max-w-xl px-[18px] pb-6 pt-2">
      <KidsPanel item={item} age={age} charts={charts} wrapPrice={wrapPrice} locale={locale} showAges={showAges} />
    </section>
  );
}

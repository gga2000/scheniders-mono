"use client";

// The small plate on a card, once the shopper has written their car: a tick
// on its strip and «يركب», or the years it is written for while they have not
// given theirs. A card without it is a part whose cars are not written, or
// others: the store never says that one does not fit. The car names are
// fetched only then.

import { useEffect, useState } from "react";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import type { CarFit } from "@scheniders/shared/car-fit";
import { cn } from "../../../helpers/utils";
import { Tick } from "./plate";
import { useCar } from "./use-car";

const FITS = { ar: "يركب", en: "Fits", ku: "دەگونجێت" };
const YOUR_CAR = { ar: "على سيارتك", en: "your car", ku: "لەگەڵ ئۆتۆمبێلەکەت" };

/** Two years stand as a number does: the add button leaves no room for a word. */
const shortYears = (fit: CarFit, locale: LocaleCode, words: (fit: CarFit, locale: LocaleCode) => string): string =>
  fit.from !== undefined && fit.to !== undefined && fit.from !== fit.to ? `${fit.from}-${fit.to}` : words(fit, locale);

export function FitsMyCar({ cars, locale, className }: { cars: string; locale: LocaleCode; className?: string }) {
  const [car] = useCar();
  const asked = car.name.trim() ? `${car.name}|${car.year}|${cars}` : "";
  /** The years are empty when nothing is left open. */
  const [yes, setYes] = useState<{ to: string; years: string } | null>(null);
  useEffect(() => {
    if (!asked) return;
    let live = true;
    void import("@scheniders/shared/car-fit").then(({ askCarFits, carYears, readCarFits }) => {
      const fits = readCarFits(cars);
      const answer = fits && askCarFits(fits, car);
      if (!live || (answer?.is !== "fits" && answer?.is !== "needs_year")) return;
      setYes({ to: asked, years: answer.is === "needs_year" ? shortYears(answer.fit, locale, carYears) : "" });
    });
    return () => {
      live = false;
    };
  }, [asked, car, cars, locale]);
  if (!asked || yes?.to !== asked) return null;
  return (
    <span data-fits-my-car className={cn("lv-fits inline-flex items-stretch overflow-hidden whitespace-nowrap rounded-[9px] border-2 border-bk-ink bg-bk-surface-alt font-bk-body font-bold leading-none text-bk-ink", className)}>
      <span data-years={yes.years ? "" : undefined} className="grid w-[22px] place-items-center bg-bk-primary text-bk-on-primary lg:w-7">
        <Tick className="size-3.5" />
      </span>
      <span className="px-[5px] py-1.5 tabular-nums lg:px-2 lg:py-2">
        <span className={cn(yes.years && "sr-only")}>{resolveI18n(FITS, locale)}</span>
        <span className="sr-only"> {resolveI18n(YOUR_CAR, locale)} </span>
        {yes.years && <bdi>{yes.years}</bdi>}
      </span>
    </span>
  );
}

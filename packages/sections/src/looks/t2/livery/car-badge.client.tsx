"use client";

// «يركب على سيارتك» on a card, once the shopper has written a car the
// product names (one for every car says nothing about theirs). The car names
// are fetched only then.

import { useEffect, useState } from "react";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { T2Icon } from "../icons";
import { useCar } from "./use-car";

const FITS = { ar: "يركب على سيارتك", en: "Fits your car", ku: "بۆ ئۆتۆمبێلەکەت دەگونجێت" };

export function FitsMyCar({ cars, locale, className }: { cars: string; locale: LocaleCode; className?: string }) {
  const [car] = useCar();
  const asked = car.name.trim() ? `${car.name}|${car.year}|${cars}` : "";
  const [fitting, setFitting] = useState("");
  useEffect(() => {
    if (!asked) return;
    let live = true;
    void import("@scheniders/shared/car-fit").then(({ askCarFits, readCarFits }) => {
      const fits = readCarFits(cars);
      if (live && fits && fits !== "all" && askCarFits(fits, car).is === "fits") setFitting(asked);
    });
    return () => {
      live = false;
    };
  }, [asked, car, cars]);
  if (!asked || fitting !== asked) return null;
  return (
    <span className={className} data-fits-my-car>
      <T2Icon name="check" className="size-3.5 shrink-0" />
      {resolveI18n(FITS, locale)}
    </span>
  );
}

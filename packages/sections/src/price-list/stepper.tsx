"use client";

import { useState } from "react";
import { amountOf, stepsFor, toLatinDigits, unitName, type LocaleCode, type SoldBy } from "@scheniders/shared";
import { QuantityNumber } from "../helpers/quantity-number";
import { useEarlyTap } from "../helpers/use-early-tap";
import { Glyph } from "./parts";
import { priceListString } from "./strings";

export const Plus = () => (
  <Glyph size={20} width={2.4}>
    <path d="M12 5v14M5 12h14" />
  </Glyph>
);

/** A plus that opens into − count + once there is one. */
export function Stepper({ name, count, label, max, locale, onAdd, onLess, onType, by = null }: {
  name: string;
  count: number;
  /** The count as it reads: «3», or «750 غم» for what is sold by weight. */
  label: string;
  max: number;
  locale: LocaleCode;
  onAdd: () => void;
  onLess: () => void;
  /** A wholesale count is typed too: nobody taps to 144. */
  onType?: (count: number) => void;
  /** Sold by the kilo, metre or litre: typed as kilos, not as a count. */
  by?: SoldBy | null;
}) {
  const earlyTap = useEarlyTap(onAdd);
  return (
    <span className="pl-step" data-on={count > 0 ? "" : undefined}>
      {count > 0 && (
        <>
          <button type="button" aria-label={priceListString("less", locale, { name })} onClick={onLess}>
            <Glyph size={20} width={2.4}><path d="M5 12h14" /></Glyph>
          </button>
          {onType ? (
            <CountInput name={name} count={count} by={by} locale={locale} onType={onType} />
          ) : (
            <output>{label === String(count) ? <QuantityNumber value={count} /> : label}</output>
          )}
        </>
      )}
      <button type="button" {...earlyTap} aria-label={priceListString("add", locale, { name })} disabled={count >= max} onClick={onAdd}>
        <Plus />
      </button>
    </span>
  );
}

const asCount = (typed: string): string => toLatinDigits(typed).replace(/\D/g, "").slice(0, 4);
const asAmount = (typed: string): string => /^\d{0,4}(\.\d{0,2})?/.exec(toLatinDigits(typed).replace(/[,٫]/, "."))?.[0] ?? "";

/** Kept as typed until the buyer leaves it: an emptied box is not «none» yet. */
function CountInput({ name, count, by, locale, onType }: { name: string; count: number; by: SoldBy | null; locale: LocaleCode; onType: (count: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? String(by ? amountOf(count, by.step) : count);
  return (
    <label className="pl-amount">
      <input
        type="text"
        inputMode={by ? "decimal" : "numeric"}
        aria-label={name}
        value={shown}
        // As wide as the number, so its unit stands right beside it.
        style={by ? { width: `${Math.max(1, shown.length)}ch` } : undefined}
        onChange={(e) => setDraft((by ? asAmount : asCount)(e.target.value))}
        onBlur={() => {
          if (draft !== null) onType(by ? stepsFor(Number(draft), by.step) : Number(draft));
          setDraft(null);
        }}
      />
      {by && <small>{unitName(by.unit, locale === "en" ? "en" : "ar")}</small>}
    </label>
  );
}

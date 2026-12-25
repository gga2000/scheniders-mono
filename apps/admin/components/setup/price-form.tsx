"use client";

import { useId, useState } from "react";
import { Loader2 } from "lucide-react";
import { MAIN_BUTTON } from "@/components/shared/kit";
import { MoneyBox } from "@/components/shared/money-box";
import { useT } from "@/lib/console-lang";
import { formatCount, formatIQD } from "@/lib/format";
import { typedAmount } from "@/lib/read-amount";
import { isSetupPrice, SETUP_PRICE_HINT, SETUP_PRICE_MAX } from "@/lib/shop-setup";
import { cn } from "@/lib/utils";

/** A delivery price as staff type it ("5,000", "٥٠٠٠"); null while it is not one. */
function typedPrice(typed: string): number | null {
  const amount = typedAmount(typed);
  return amount !== null && isSetupPrice(amount) ? amount : null;
}

/** Where a price counts: Baghdad has its own, the rest of the country shares one. */
type Place = "baghdad" | "others";

/** Two delivery prices staff type while the owner says them. The boxes start empty: a price nobody asked about must not be one press away. */
export function PriceForm({ onSave, saving, busy }: { onSave: (prices: { baghdad: number; others: number }) => void; saving: boolean; busy: boolean }) {
  const t = useT();
  const [typed, setTyped] = useState({ baghdad: "", others: "" });
  // The box being typed in: half a price is not a wrong one yet.
  const [typing, setTyping] = useState<Place | null>(null);
  const baghdad = typedPrice(typed.baghdad);
  const others = typedPrice(typed.others);
  const ready = baghdad !== null && others !== null;
  const box = (place: Place, amount: number | null) => ({
    value: typed[place],
    wrong: typing !== place && typed[place] !== "" && amount === null,
    onChange: (text: string) => setTyped({ ...typed, [place]: text }),
    onTyping: (on: boolean) => setTyping(on ? place : null),
  });
  const boxes = { baghdad: box("baghdad", baghdad), others: box("others", others) };
  return (
    <form
      className="grid grid-cols-1 gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready && !busy) onSave({ baghdad, others });
      }}
    >
      {/* Two boxes side by side on a phone too: the owner says both prices in one breath. */}
      <div className="grid grid-cols-2 items-end gap-3 sm:flex sm:flex-wrap">
        <PriceBox label="Baghdad" {...boxes.baghdad} />
        <PriceBox label={t("Everywhere else", "باقي المحافظات")} {...boxes.others} />
        <button type="submit" className={cn(MAIN_BUTTON, "max-sm:col-span-2")} disabled={!ready || busy} aria-busy={saving}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {ready ? t("Save prices", "احفظ الأسعار") : t("Type both prices first", "اكتب السعرين أول")}
        </button>
      </div>
      {(boxes.baghdad.wrong || boxes.others.wrong) && (
        <p role="alert" className="text-[13px] text-[var(--ink-red)]">
          {t(
            `Write the whole price, like 5,000. 0 means free delivery, and the most is ${formatIQD(SETUP_PRICE_MAX)}.`,
            `اكتب السعر كامل، مثل 5,000. الصفر يعني توصيل مجاني، وأعلى سعر ${formatIQD(SETUP_PRICE_MAX)}.`,
          )}
        </p>
      )}
    </form>
  );
}

interface PriceBoxProps {
  label: string;
  value: string;
  wrong: boolean;
  onChange: (value: string) => void;
  onTyping: (on: boolean) => void;
}

function PriceBox({ label, value, wrong, onChange, onTyping }: PriceBoxProps) {
  const id = useId();
  return (
    <div className="grid min-w-0 grid-cols-1 gap-1.5" onFocus={() => onTyping(true)} onBlur={() => onTyping(false)}>
      <label htmlFor={id} className="text-[13px] font-semibold text-foreground/80">
        {label}
      </label>
      <MoneyBox id={id} value={value} onChange={onChange} wrong={wrong} placeholder={formatCount(SETUP_PRICE_HINT)} onFocus={(e) => e.target.select()} maxLength={12} className="sm:w-[150px]" />
    </div>
  );
}

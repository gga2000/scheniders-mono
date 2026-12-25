"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { useT } from "@/lib/console-lang";
import { formatCount, formatIQD } from "@/lib/format";
import { typedAmount } from "@/lib/read-amount";
import { isSetupPrice, SETUP_PRICE_MAX, SETUP_PRICE_START } from "@/lib/shop-setup";
import { cn } from "@/lib/utils";
import { DARK } from "./setup-buttons";

/** A delivery price as staff type it ("5,000", "٥٠٠٠"); null while it is not one. */
function typedPrice(typed: string): number | null {
  const amount = typedAmount(typed);
  return amount !== null && isSetupPrice(amount) ? amount : null;
}

/** Two delivery prices staff type while the owner says them. */
export function PriceForm({ onSave, saving, busy }: { onSave: (prices: { baghdad: number; others: number }) => void; saving: boolean; busy: boolean }) {
  const t = useT();
  const [typed, setTyped] = useState({ baghdad: formatCount(SETUP_PRICE_START), others: formatCount(SETUP_PRICE_START) });
  const baghdad = typedPrice(typed.baghdad);
  const others = typedPrice(typed.others);
  const ready = baghdad !== null && others !== null;
  return (
    <form
      className="grid grid-cols-1 gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready && !busy) onSave({ baghdad, others });
      }}
    >
      <div className="flex flex-wrap items-end gap-3">
        <PriceBox label={t("Baghdad", "بغداد")} value={typed.baghdad} wrong={baghdad === null} onChange={(text) => setTyped({ ...typed, baghdad: text })} />
        <PriceBox label={t("Everywhere else", "باقي المحافظات")} value={typed.others} wrong={others === null} onChange={(text) => setTyped({ ...typed, others: text })} />
        <button type="submit" className={DARK} disabled={!ready || busy}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {t("Save prices", "احفظ الأسعار")}
        </button>
      </div>
      {!ready && (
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

function PriceBox({ label, value, wrong, onChange }: { label: string; value: string; wrong: boolean; onChange: (value: string) => void }) {
  return (
    <label className="grid gap-1.5 text-[13px] font-semibold text-foreground/80">
      {label}
      <span className={cn("flex h-10 w-[150px] items-center gap-2 rounded-xl border bg-[var(--card-bg)] px-3", wrong ? "border-[var(--ink-red)]" : "border-[var(--card-border)] focus-within:border-foreground/40")}>
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={(e) => e.target.select()}
          inputMode="numeric"
          autoComplete="off"
          aria-invalid={wrong || undefined}
          maxLength={12}
          className="w-full min-w-0 bg-transparent text-[15px] font-semibold tabular-nums text-foreground outline-none"
        />
        <span className="shrink-0 text-[13px] font-normal text-foreground/65">IQD</span>
      </span>
    </label>
  );
}

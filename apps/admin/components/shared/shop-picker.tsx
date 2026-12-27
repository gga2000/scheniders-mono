"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Loader2, Search, X } from "lucide-react";
import { LoadFailedLine } from "@/components/shared/load-failed-line";
import { StaleLine } from "@/components/shared/stale-line";
import { useFind } from "@/hooks/use-my-work";
import { useSettled } from "@/hooks/use-settled";
import { useT } from "@/lib/console-lang";
import { FIND_MAX_LENGTH, FIND_MIN_LENGTH } from "@/lib/my-work";
import { cn } from "@/lib/utils";

export interface PickedShop {
  id: string;
  name: string;
  number: number | null;
}

interface ShopPickerProps {
  picked: PickedShop | null;
  onPick: (shop: PickedShop) => void;
  onClear: () => void;
  /** What the cross does, in the words of the page: "Show every shop", "No shop". */
  clearLabel: string;
  /** "filter" is as wide as the filters beside it and dark while it holds a shop; "field" fills its form. */
  look: "filter" | "field";
}

/** One shop, found by name or number (the top search's own read), then shown with a cross to let it go. */
export function ShopPicker({ picked, onPick, onClear, clearLabel, look }: ShopPickerProps) {
  if (!picked) return <ShopSearch onPick={onPick} look={look} />;
  return (
    <div
      className={cn(
        "flex h-11 items-center gap-2 rounded-xl border bg-[var(--card-bg)] pl-3 pr-1.5 text-sm font-semibold text-foreground",
        look === "filter" ? "w-[260px] border-foreground" : "w-full border-[var(--card-border)]",
      )}
    >
      <span className="name-dir min-w-0 flex-1 truncate" title={picked.name}>
        {picked.name}
      </span>
      {picked.number !== null && (
        <span lang="en" className="shrink-0 text-[13px] font-normal tabular-nums text-foreground/70">
          #{picked.number}
        </span>
      )}
      <button
        type="button"
        onClick={onClear}
        aria-label={clearLabel}
        title={clearLabel}
        className="shrink-0 rounded-lg p-1.5 text-foreground/70 transition-colors hover:bg-foreground/5 hover:text-foreground"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

function ShopSearch({ onPick, look }: Pick<ShopPickerProps, "onPick" | "look">) {
  const t = useT();
  const listId = useId();
  const boxRef = useRef<HTMLDivElement>(null);
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const typed = text.trim();
  const asked = useSettled(typed, 250);
  const long = typed.length >= FIND_MIN_LENGTH;
  const read = useFind(asked, asked.length >= FIND_MIN_LENGTH);
  // The answer to an earlier word is not shown as this one's.
  const shops = typed === asked && read.data?.query === asked ? read.data.shops : undefined;
  const failed = typed === asked && read.isError && !shops;
  const what = t("the shops", "المتاجر");

  useEffect(() => {
    const outside = (e: MouseEvent) => {
      if (e.target instanceof Node && !boxRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", outside);
    return () => document.removeEventListener("mousedown", outside);
  }, []);

  return (
    <div ref={boxRef} className={cn("relative", look === "filter" ? "w-[260px]" : "w-full")}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/70" aria-hidden="true" />
      <input
        type="text"
        role="combobox"
        aria-expanded={open && long}
        aria-controls={listId}
        aria-label={t("Shop name or number", "اسم المتجر أو رقمه")}
        placeholder={t("Shop name or number", "اسم المتجر أو رقمه")}
        value={text}
        maxLength={FIND_MAX_LENGTH}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        // Enter picks the only shop found; in a form it must not send the form.
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          if (shops?.length === 1) onPick({ id: shops[0].id, name: shops[0].name, number: shops[0].number });
        }}
        className={cn(
          "h-11 w-full rounded-xl border border-[var(--card-border)] pl-9 pr-9 text-sm text-foreground transition-colors placeholder:font-normal focus:outline-none",
          look === "filter"
            ? "bg-[var(--card-bg)] font-semibold placeholder:text-foreground/70 hover:border-foreground/30 focus:border-foreground"
            : "bg-transparent placeholder:text-foreground/60 focus:border-foreground/40",
        )}
      />
      {long && !shops && !failed && (
        <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-foreground/70" aria-label={t("Searching", "دا ندوّر")} />
      )}
      {open && long && (shops || failed) && (
        <div
          id={listId}
          className={cn(
            "absolute left-0 top-full z-30 mt-1.5 overflow-y-auto rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] py-1.5 shadow-xl shadow-black/10",
            look === "filter" ? "max-h-80 w-[340px]" : "max-h-44 w-full",
          )}
        >
          {shops && <StaleLine read={read} what={what} kept="list" className="px-4 py-2.5" />}
          {failed ? (
            <LoadFailedLine what={what} error={read.error} onRetry={() => void read.refetch()} retrying={read.isFetching} className="px-4 py-2.5" />
          ) : shops?.length === 0 ? (
            <p className="px-4 py-2.5 text-[13px] text-foreground/70">{t("No shop has this name or number.", "ماكو متجر بهذا الاسم أو الرقم.")}</p>
          ) : (
            shops?.map((shop) => (
              <button
                key={shop.id}
                type="button"
                onClick={() => onPick({ id: shop.id, name: shop.name, number: shop.number })}
                className="flex w-full items-baseline gap-2 px-4 py-2 text-left text-sm transition-colors hover:bg-foreground/5 focus-visible:bg-foreground/5"
              >
                <span className="name-dir min-w-0 truncate font-semibold text-foreground" title={shop.name}>
                  {shop.name}
                </span>
                {shop.number !== null && (
                  <span lang="en" className="ml-auto shrink-0 text-[13px] tabular-nums text-foreground/70">
                    #{shop.number}
                  </span>
                )}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Loader2, Search, X } from "lucide-react";
import { LoadFailedLine } from "@/components/shared/load-failed-line";
import { StaleLine } from "@/components/shared/stale-line";
import { useFind } from "@/hooks/use-my-work";
import { useSettled } from "@/hooks/use-settled";
import { FIND_MAX_LENGTH, FIND_MIN_LENGTH } from "@/lib/my-work";

export interface PickedShop {
  id: string;
  name: string;
  number: number | null;
}

/**
 * The Activity log's shop: a box that finds a shop by name or number (the top
 * search's own read), then the shop picked, with a cross to let it go.
 */
export function ShopFilter({ picked, onPick, onClear }: { picked: PickedShop | null; onPick: (shop: PickedShop) => void; onClear: () => void }) {
  if (!picked) return <ShopSearch onPick={onPick} />;
  return (
    <div className="flex h-11 w-[260px] items-center gap-2 rounded-xl border border-foreground bg-[var(--card-bg)] pl-3 pr-1.5 text-sm font-semibold text-foreground">
      <span className="name-dir min-w-0 flex-1 truncate" title={picked.name}>
        {picked.name}
      </span>
      {picked.number !== null && <span className="shrink-0 text-[13px] font-normal tabular-nums text-foreground/70">#{picked.number}</span>}
      <button
        type="button"
        onClick={onClear}
        aria-label="Show every shop"
        title="Show every shop"
        className="shrink-0 rounded-lg p-1.5 text-foreground/70 transition-colors hover:bg-foreground/5 hover:text-foreground"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

function ShopSearch({ onPick }: { onPick: (shop: PickedShop) => void }) {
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

  useEffect(() => {
    const outside = (e: MouseEvent) => {
      if (e.target instanceof Node && !boxRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", outside);
    return () => document.removeEventListener("mousedown", outside);
  }, []);

  return (
    <div ref={boxRef} className="relative w-[260px]">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/70" aria-hidden="true" />
      <input
        type="text"
        role="combobox"
        aria-expanded={open && long}
        aria-controls={listId}
        aria-label="Shop name or number"
        placeholder="Shop name or number"
        value={text}
        maxLength={FIND_MAX_LENGTH}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        className="h-11 w-full rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] pl-9 pr-9 text-sm font-semibold text-foreground transition-colors placeholder:font-normal placeholder:text-foreground/70 hover:border-foreground/30 focus:border-foreground focus:outline-none"
      />
      {long && !shops && !failed && (
        <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-foreground/70" aria-label="Searching" />
      )}
      {open && long && (shops || failed) && (
        <div
          id={listId}
          className="absolute left-0 top-full z-30 mt-1.5 max-h-80 w-[340px] overflow-y-auto rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] py-1.5 shadow-xl shadow-black/10"
        >
          {shops && <StaleLine read={read} what="the shops" kept="list" className="px-4 py-2.5" />}
          {failed ? (
            <LoadFailedLine what="the shops" error={read.error} onRetry={() => void read.refetch()} retrying={read.isFetching} className="px-4 py-2.5" />
          ) : shops?.length === 0 ? (
            <p className="px-4 py-2.5 text-[13px] text-foreground/70">No shop has this name or number.</p>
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
                {shop.number !== null && <span className="ml-auto shrink-0 text-[13px] tabular-nums text-foreground/70">#{shop.number}</span>}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

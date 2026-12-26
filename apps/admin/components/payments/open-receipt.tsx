"use client";

import { useState } from "react";
import { ReceiptText } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/console-lang";
import type { DayReceipt } from "@/lib/money-close";
import { useKeptLink } from "@/hooks/use-kept-link";
import { ReceiptZoom } from "@/components/payments/receipt-zoom";

const SHAPE = "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition-colors hover:bg-foreground/5";

/**
 * One receipt of a day, whatever became of it: its photo over the page, a PDF
 * in its own tab. `inWords` where it is the next thing to do, else an icon at
 * the end of its line.
 */
export function OpenReceipt({ receipt, inWords = false }: { receipt: DayReceipt; inWords?: boolean }) {
  const t = useT();
  const url = receipt.receipt_url;
  const [src, takeNewest] = useKeptLink(url ?? "");
  const [open, setOpen] = useState(false);
  if (!url) return null;
  const shop = receipt.shop ?? t("a shop", "متجر");
  const words = t("Open receipt", "افتح الوصل");
  const look = {
    className: cn(SHAPE, inWords ? "border border-current/30 bg-[var(--card-bg)] px-3 text-foreground" : "w-9 text-foreground/70 hover:text-foreground"),
    title: inWords ? undefined : words,
    "aria-label": `${words}: ${shop}`,
    children: (
      <>
        <ReceiptText className="h-4 w-4 shrink-0" aria-hidden />
        {inWords && words}
      </>
    ),
  };
  if (receipt.receipt_kind === "pdf") return <a href={url} target="_blank" rel="noreferrer" {...look} />;
  // The link lasts 15 minutes and the page may be older: the newest one opens, and is asked for once more if it ran out.
  const failed = () => {
    if (src !== url) return takeNewest();
    setOpen(false);
    toast.error(t("The photo did not open. Try again.", "الصورة ما انفتحت. جرّب مرة ثانية."));
  };
  return (
    <>
      <button
        type="button"
        onClick={() => {
          takeNewest();
          setOpen(true);
        }}
        {...look}
      />
      <ReceiptZoom open={open} onOpenChange={setOpen} src={src} alt={t(`Receipt from ${shop}`, `وصل من ${shop}`)} onError={failed} />
    </>
  );
}

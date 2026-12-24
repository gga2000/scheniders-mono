"use client";

import Image from "next/image";
import { ExternalLink, FileText } from "lucide-react";
import type { TopupQueueItem } from "@/lib/topup-queue";
import { useT } from "@/lib/console-lang";

/** The receipt the shop uploaded: a photo to open full size, or a PDF to open. */
export function ReceiptFile({ row }: { row: Pick<TopupQueueItem, "receipt_url" | "receipt_kind" | "business_name"> }) {
  const t = useT();
  if (!row.receipt_url) {
    return <div className="flex h-48 w-36 items-center justify-center rounded-xl bg-foreground/5 text-xs text-foreground/70">{t("No file", "ماكو ملف")}</div>;
  }
  if (row.receipt_kind === "pdf") {
    return (
      <a
        href={row.receipt_url}
        target="_blank"
        rel="noreferrer"
        className="flex h-48 w-36 flex-col items-center justify-center gap-1 rounded-xl border border-[var(--card-border)] text-xs font-semibold text-[var(--ink-blue)] hover:bg-blue-500/10"
      >
        <FileText className="w-6 h-6" />
        {t("Open PDF", "افتح PDF")}
      </a>
    );
  }
  return (
    <a href={row.receipt_url} target="_blank" rel="noreferrer" className="group relative block h-48 w-36 shrink-0 overflow-hidden rounded-xl border border-[var(--card-border)]">
      {/* A short-lived signed link to a private file: shown as it is, never copied into the image cache. */}
      <Image
        src={row.receipt_url}
        alt={t(`Receipt from ${row.business_name ?? "the shop"}`, `وصل من ${row.business_name ?? "المتجر"}`)}
        fill
        unoptimized
        sizes="144px"
        className="object-cover object-top"
      />
      <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-black/65 py-1 text-xs font-semibold text-white group-hover:bg-black/80">
        <ExternalLink className="w-3 h-3" />
        {t("Full size", "الحجم الكامل")}
      </span>
    </a>
  );
}

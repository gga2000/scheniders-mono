"use client";

import { useState } from "react";
import Image from "next/image";
import { ExternalLink, FileText, FileX, ImageOff, Maximize2, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { TopupQueueItem } from "@/lib/topup-queue";
import { useKeptLink } from "@/hooks/use-kept-link";
import { ReceiptZoom } from "@/components/payments/receipt-zoom";
import { useT } from "@/lib/console-lang";

const BOX = "min-h-0 w-full flex-1 rounded-xl border border-[var(--card-border)] bg-foreground/[0.04]";
const BUTTON = "inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-semibold";

type ReceiptFileRow = Pick<TopupQueueItem, "receipt_url" | "receipt_kind" | "business_name">;

/** The receipt the shop uploaded, filling the box it is put in: a photo to enlarge in place, or a PDF to open. */
export function ReceiptFile({ row }: { row: ReceiptFileRow }) {
  const t = useT();
  if (!row.receipt_url) {
    return (
      <NoPicture icon={FileX} title={t("No file", "ماكو ملف")}>
        {t("The file did not come with this receipt.", "الملف ما وصل ويا هذا الوصل.")}
      </NoPicture>
    );
  }
  if (row.receipt_kind === "pdf") {
    return (
      <NoPicture icon={FileText} title={t("This receipt is a PDF", "هذا الوصل ملف PDF")}>
        <a href={row.receipt_url} target="_blank" rel="noreferrer" className={cn(BUTTON, "bg-foreground text-background hover:opacity-90")}>
          <ExternalLink className="h-3.5 w-3.5" />
          {t("Open PDF", "افتح PDF")}
        </a>
      </NoPicture>
    );
  }
  return <ReceiptPhoto url={row.receipt_url} shop={row.business_name ?? t("the shop", "المتجر")} />;
}

function ReceiptPhoto({ url, shop }: { url: string; shop: string }) {
  const t = useT();
  const [src, takeNewest] = useKeptLink(url);
  const [state, setState] = useState<"loading" | "shown" | "broken">("loading");
  const [zoomed, setZoomed] = useState(false);
  const alt = t(`Receipt from ${shop}`, `وصل من ${shop}`);
  // The kept link may only be old: the newest gets its turn before the photo is called broken.
  const failed = () => {
    if (src === url) setState("broken");
    else takeNewest();
  };

  if (state === "broken") {
    return (
      <NoPicture icon={ImageOff} title={t("The photo did not open", "الصورة ما انفتحت")}>
        <button
          type="button"
          onClick={() => {
            takeNewest();
            setState("loading");
          }}
          className={cn(BUTTON, "bg-foreground text-background hover:opacity-90")}
        >
          {t("Try again", "جرّب مرة ثانية")}
        </button>
        <NewTabLink url={url} />
      </NoPicture>
    );
  }
  return (
    <div className="flex h-full w-full flex-col items-center gap-1.5">
      <button
        type="button"
        onClick={() => setZoomed(true)}
        aria-label={t("Enlarge the photo", "كبّر الصورة")}
        className={cn(BOX, "group relative block cursor-zoom-in overflow-hidden", state === "loading" && "motion-safe:animate-pulse")}
      >
        {/* A short-lived signed link to a private file: shown as it is, never copied into the image cache. */}
        <Image
          src={src}
          alt={alt}
          fill
          unoptimized
          sizes="420px"
          className="object-contain"
          onLoad={() => setState("shown")}
          onError={failed}
        />
        <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-lg bg-black/70 px-2 py-1 text-xs font-semibold text-white group-hover:bg-black/85">
          <Maximize2 className="h-3 w-3" />
          {t("Enlarge", "كبّر")}
        </span>
      </button>
      <NewTabLink url={url} />
      <ReceiptZoom open={zoomed} onOpenChange={setZoomed} src={src} alt={alt} onError={failed} />
    </div>
  );
}

function NewTabLink({ url }: { url: string }) {
  const t = useT();
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 rounded text-xs font-medium text-foreground/70 hover:text-foreground hover:underline"
    >
      <ExternalLink className="h-3 w-3" />
      {t("Open in new tab", "افتحها بصفحة ثانية")}
    </a>
  );
}

/** The photo's box when there is no photo to draw: why, and what to press. */
function NoPicture({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: React.ReactNode }) {
  return (
    <div className="flex h-full w-full flex-col">
      <div className={cn(BOX, "flex flex-col items-center justify-center gap-2.5 px-4 text-center text-[13px] text-foreground/70")}>
        <Icon className="h-8 w-8" />
        <p className="text-sm font-semibold text-foreground">{title}</p>
        {children}
      </div>
    </div>
  );
}

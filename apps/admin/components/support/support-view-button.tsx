"use client";

import { useState } from "react";
import { Copy, Eye, Loader2, Square } from "lucide-react";
import { toast } from "sonner";
import { useLiveTick } from "@/hooks/use-live-tick";
import { formatTime } from "@/lib/format";
import { useSupportViewEnd, useSupportViewStart } from "@/hooks/use-support-cases";
import { useT } from "@/lib/console-lang";

/**
 * "View as merchant": the merchant's own app, look only, for 30 minutes.
 * The link signs in once; a private window keeps the staff member's own shop
 * sign-in (if any) untouched. The merchant sees every visit.
 */
export function SupportViewButton({ tenantId }: { tenantId: string }) {
  const start = useSupportViewStart();
  const end = useSupportViewEnd();
  const t = useT();
  const [opened, setLink] = useState<{ url: string; expiresAt: string } | null>(null);
  // A look runs out on its own after 30 minutes: then there is nothing to
  // open, copy or end, and support_view_end would close nothing.
  const now = useLiveTick(15_000);
  const link = opened && Date.parse(opened.expiresAt) > now ? opened : null;

  const open = () =>
    start.mutate(tenantId, {
      onSuccess: (result) => setLink(result),
      onError: (error) => toast.error(error.message),
    });

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.url);
      toast.success(t("Link copied. Paste it in a private window.", "انّسخ الرابط. الصقه بنافذة خاصة."));
    } catch {
      toast.error(t("Could not copy. Use Open instead.", "ما كدرنا ننسخ. استعمل افتح بداله."));
    }
  };

  const stop = () =>
    end.mutate(undefined, {
      onSuccess: () => {
        setLink(null);
        toast.success(t("Merchant view ended", "انتهت المشاهدة كتاجر"));
      },
      onError: (error) => toast.error(error.message),
    });

  if (!link) {
    return (
      <button
        type="button"
        disabled={start.isPending}
        onClick={open}
        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--card-border)] px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-foreground/5 disabled:opacity-50"
      >
        {start.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Eye className="h-3.5 w-3.5" />}
        {t("View as merchant", "شوف كتاجر")}
      </button>
    );
  }

  const until = formatTime(link.expiresAt);
  return (
    <div className="space-y-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-[var(--ink-amber)]">
      <p>
        {t(
          `Look only, until ${until}. Nothing can be changed, and the merchant sees this visit. Use a private window if you are signed in to a shop in this browser.`,
          `مشاهدة بس، لحد ${until}. ما تكدر تغيّر شي، والتاجر يشوف هاي الزيارة. استعمل نافذة خاصة إذا انت داخل لمتجر بهذا المتصفح.`,
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => window.open(link.url, "_blank", "noopener,noreferrer")}
          className="inline-flex items-center gap-1.5 rounded-full bg-foreground px-3 py-1.5 font-semibold text-background"
        >
          <Eye className="h-3.5 w-3.5" />
          {t("Open", "افتح")}
        </button>
        <button
          type="button"
          onClick={() => void copy()}
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-1.5 font-semibold text-foreground"
        >
          <Copy className="h-3.5 w-3.5" />
          {t("Copy link", "انسخ الرابط")}
        </button>
        <button
          type="button"
          disabled={end.isPending}
          onClick={stop}
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-1.5 font-semibold text-foreground disabled:opacity-50"
        >
          <Square className="h-3.5 w-3.5" />
          {t("End now", "انهيها هسه")}
        </button>
      </div>
    </div>
  );
}

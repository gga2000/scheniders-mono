"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Loader2, MinusCircle, RotateCw, Stethoscope, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSupportShopCheck } from "@/hooks/use-support-cases";
import { shopCheckLines, type CheckState } from "@/lib/support-shop-check";
import { formatTime } from "@/lib/format";
import { LoadFailedLine } from "@/components/shared/load-failed-line";
import { StaleLine } from "@/components/shared/stale-line";
import { useConsoleLang, useT } from "@/lib/console-lang";

const STATE_ICON: Record<CheckState, { icon: typeof CheckCircle2; className: string; label: string; labelAr: string }> = {
  ok: { icon: CheckCircle2, className: "text-[var(--ink-green)]", label: "Fine", labelAr: "تمام" },
  look: { icon: AlertTriangle, className: "text-[var(--ink-amber)]", label: "Worth a look", labelAr: "يستاهل نظرة" },
  broken: { icon: XCircle, className: "text-[var(--ink-red)]", label: "Broken", labelAr: "خربان" },
  none: { icon: MinusCircle, className: "text-foreground/70", label: "Not in use", labelAr: "مو مستعمل" },
};

/** One button runs every check on the shop that wrote; red lines first. */
export function SupportShopCheck({ caseId }: { caseId: string }) {
  const t = useT();
  const lang = useConsoleLang();
  const [asked, setAsked] = useState(false);
  const check = useSupportShopCheck(caseId, asked);

  if (!asked) {
    return (
      <button
        type="button"
        onClick={() => setAsked(true)}
        className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-foreground px-3 py-2 text-xs font-semibold text-background transition-opacity hover:opacity-90"
      >
        <Stethoscope className="h-3.5 w-3.5" />
        {t("Check this shop", "افحص هذا المتجر")}
      </button>
    );
  }

  if (check.isError && !check.data) {
    return (
      <LoadFailedLine
        what={t("the shop check", "فحص المتجر")}
        onRetry={() => void check.refetch()}
        retrying={check.isFetching}
        error={check.error}
        className="rounded-xl border border-red-200 bg-red-500/5 p-3"
      />
    );
  }

  if (!check.data) {
    return (
      <div className="flex items-center justify-center gap-2 py-3 text-xs text-foreground-muted">
        <Loader2 className="h-4 w-4 animate-spin" />
        {t("Checking the shop...", "دا نفحص المتجر...")}
      </div>
    );
  }

  const order: Record<CheckState, number> = { broken: 0, look: 1, ok: 2, none: 3 };
  const lines = shopCheckLines(check.data.check, check.data.tenantId, undefined, lang).sort((a, b) => order[a.state] - order[b.state]);
  const broken = lines.filter((l) => l.state === "broken").length;
  const look = lines.filter((l) => l.state === "look").length;
  const checkedAt = formatTime(check.data.check.checked_at);

  return (
    <div className="space-y-2">
      <StaleLine read={check} what={t("the shop check", "فحص المتجر")} kept="page" />
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 whitespace-nowrap">
        <div className="flex items-baseline gap-2 text-xs">
          <span className="name-dir font-semibold text-foreground">{broken > 0
            ? t(`${broken} broken`, broken === 1 ? "شي واحد خربان" : `${broken} أشياء خربانة`)
            : look > 0
              ? t(`${look} worth a look`, look === 1 ? "شي واحد يستاهل نظرة" : `${look} أشياء تستاهل نظرة`)
              : t("All fine", "كلشي تمام")}</span>
          <span className="name-dir text-foreground/70">
            {t("at", "الساعة")} {checkedAt}
          </span>
        </div>
        <button
          type="button"
          onClick={() => check.refetch()}
          disabled={check.isFetching}
          className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-foreground/70 transition-colors hover:bg-foreground/5 disabled:opacity-50"
        >
          <RotateCw className={cn("h-3 w-3", check.isFetching && "animate-spin")} />
          {t("Check again", "افحص مرة ثانية")}
        </button>
      </div>
      <ul className="space-y-1.5">
        {lines.map((line) => {
          const { icon: Icon, className, label: labelEn, labelAr } = STATE_ICON[line.state];
          const label = t(labelEn, labelAr);
          const body = (
            <>
              <Icon className={cn("mt-0.5 h-3.5 w-3.5 shrink-0", className)} aria-label={label} />
              <span className="min-w-0">
                <span className="name-dir block font-semibold text-foreground">{line.label}</span>
                <span className="name-dir block break-words text-foreground/70">{line.text}</span>
              </span>
            </>
          );
          const row = cn(
            "flex items-start gap-2 rounded-lg px-2 py-1.5 text-xs",
            line.state === "broken" && "bg-red-500/5",
            line.state === "look" && "bg-amber-500/5",
          );
          if (!line.href) {
            return (
              <li key={line.key} className={row}>
                {body}
              </li>
            );
          }
          const external = line.href.startsWith("https://");
          return (
            <li key={line.key}>
              <Link
                href={line.href}
                target={external ? "_blank" : undefined}
                rel={external ? "noreferrer" : undefined}
                className={cn(row, "transition-colors hover:bg-foreground/5")}
              >
                {body}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

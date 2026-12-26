"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import { ChevronLeft, Lock } from "lucide-react";
import type { PlanFeature } from "@scheniders/shared/plan-features";
import { cn } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { usePlayApp } from "@/hooks/use-play-app";
import { useUpgradeStore } from "@/store/use-upgrade-store";
import { PlanBadge } from "./plan-badge";
import { PlanLockedCard } from "./plan-locked-card";
import { PLAN_BUTTON, PLAN_INK, PLAN_INK_MUTED } from "./plan-look";
import type { PlanSampleKind } from "./plan-sample";

// Only a shop with a locked card downloads its picture.
const PlanSample = dynamic(() => import("./plan-sample").then((mod) => ({ default: mod.PlanSample })), { ssr: false });

/**
 * A page or tab that a plan opens (phase 2, Ali 2026-12-11 "go"): the tool
 * when the shop's plan opens it, else the locked card in its place, in
 * Team's ink and accent. What the shop already saved stays; it only waits
 * behind the lock (freeze, never take away). Jobs and routes that run a tool
 * on the server check the plan there too (lib/plan-gate.ts), and the database
 * refuses a tool the plan does not open (lib/plan-server-checks.test.ts lists
 * where each one is checked).
 */
export function PlanGate({
    feature,
    children,
    variant = "card",
    className,
}: {
    feature: PlanFeature;
    children: ReactNode;
    /** "card" where a page or tab would be; "row" inside a dialog, a form or a list. */
    variant?: "card" | "row";
    className?: string;
}) {
    const { allowed } = usePlanFeature(feature);
    if (allowed) return <>{children}</>;
    if (variant === "row") return <PlanLockedRow feature={feature} className={className} />;
    return (
        <div className={cn("py-6", className)}>
            <PlanLockedCard feature={feature} />
        </div>
    );
}

/**
 * A locked tool inside a dialog, a form or a list, like the bot row: one ink
 * line with the lock, the tool's name and its plan; a click opens the
 * upgrade panel. Google Play's copy: the lock and the name, nothing to click.
 */
export function PlanLockedRow({
    feature,
    body: bodyLine,
    className,
}: {
    feature: PlanFeature;
    /** The second line, when the row says more than "tap to see" (a tool the store still runs). */
    body?: string;
    className?: string;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const playApp = usePlayApp();
    const { needs } = usePlanFeature(feature);
    const show = useUpgradeStore((s) => s.show);
    const body = (
        <>
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-(--nav-accent)">
                <Lock className="size-4" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
                <span dir={dir} className="block text-left text-sm font-bold">{t(`gate.name.${feature}`)}</span>
                <span dir={dir} className={cn("block text-left text-xs", PLAN_INK_MUTED)}>
                    {bodyLine ?? (playApp ? t("gate.play.body") : t("gate.row.body"))}
                </span>
            </span>
            {!playApp && (
                <>
                    <PlanBadge plan={needs} onInk />
                    <ChevronLeft className={cn("size-4 shrink-0", PLAN_INK_MUTED)} aria-hidden="true" />
                </>
            )}
        </>
    );
    const look = cn("flex w-full items-center gap-3 rounded-2xl px-4 py-3 dark:bg-(--ink) dark:ring-1 dark:ring-white/10", PLAN_INK, className);
    if (playApp) {
        return (
            <div data-testid={`plan-locked-row-${feature}`} className={look}>
                {body}
            </div>
        );
    }
    return (
        <button
            type="button"
            data-testid={`plan-locked-row-${feature}`}
            onClick={() => show(feature)}
            className={cn(look, "transition-colors hover:bg-(--ink-hover)")}
        >
            {body}
        </button>
    );
}

/**
 * The small lock beside a tab or menu item whose tool the shop's plan does
 * not open yet: an ink dot with the accent lock, so the merchant sees it
 * before the click. Nothing when the plan opens it.
 */
export function PlanTabLock({ feature, className }: { feature: PlanFeature; className?: string }) {
    const { t } = useLanguage();
    const { allowed, needs } = usePlanFeature(feature);
    const playApp = usePlayApp();
    if (allowed) return null;
    // Google Play's copy names no plan: the lock alone.
    const label = playApp ? t("gate.locked") : t(`gate.badge.${needs}`);
    return (
        <span
            data-testid={`plan-tab-lock-${feature}`}
            title={label}
            className={cn(
                "inline-flex size-[18px] shrink-0 items-center justify-center rounded-full bg-(--ink)",
                needs === "professional" ? "text-[#E4C1F9]" : "text-(--nav-accent)",
                className,
            )}
        >
            <Lock className="size-2.5" aria-hidden="true" />
            <span className="sr-only">{label}</span>
        </span>
    );
}

/**
 * A dashboard or page widget whose tool the plan does not open: the widget's
 * own card, light like Home's, with its title, one line on what opens, a pale
 * sample of it marked «مثال», and the ink button to the upgrade panel. Several can sit on one page without
 * turning it dark. Google Play's copy: the lock and the title only.
 */
export function PlanLockedTile({
    feature,
    title,
    sample,
    className,
}: {
    feature: PlanFeature;
    /** The widget's own title, already in the shop's language. */
    title: string;
    /** The picture of what the plan opens. */
    sample: PlanSampleKind;
    className?: string;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const playApp = usePlayApp();
    const { needs } = usePlanFeature(feature);
    const show = useUpgradeStore((s) => s.show);
    return (
        <section
            data-testid={`plan-locked-tile-${feature}`}
            aria-label={title}
            className={cn(
                "flex h-full min-h-[220px] flex-col justify-between gap-5 rounded-3xl border border-(--card-border) bg-(--card-bg) p-6",
                className,
            )}
        >
            <div className="space-y-2">
                <div className="flex items-center justify-between gap-3">
                    <h3 dir={dir} className="text-left text-base font-bold">{title}</h3>
                    <PlanTabLock feature={feature} className="size-6" />
                </div>
                <p dir={dir} className="text-left text-sm leading-relaxed text-muted-foreground">
                    {playApp ? t("gate.play.body") : t(`gate.tile.${feature}`)}
                </p>
            </div>
            {!playApp && (
                <div className={cn("flex flex-1 flex-col gap-2", sample === "year" ? "min-h-[240px]" : "min-h-[150px]")}>
                    <span dir={dir} className="self-start rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-bold text-stone-600 dark:bg-white/10 dark:text-stone-300">{t("gate.tile.sample")}</span>
                    <div className="relative min-h-0 flex-1">
                        <div className="absolute inset-0"><PlanSample kind={sample} /></div>
                    </div>
                </div>
            )}
            {!playApp && (
                <button
                    type="button"
                    onClick={() => show(feature)}
                    className={cn("self-start rounded-2xl px-4 py-2.5 text-sm font-bold", PLAN_BUTTON)}
                >
                    {t(`gate.tile.cta.${needs}`)}
                </button>
            )}
        </section>
    );
}

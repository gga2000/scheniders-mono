"use client";

import { useState } from "react";
import { useModalFocus } from "@scheniders/ui/focus-return";
import { Captions, Compass, DoorOpen, Globe, Package, Store, User, Users, type LucideIcon } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { FoundationStep } from "@/lib/merchant-guide/foundation";
import { lineText, type GuideLocale } from "@/lib/merchant-guide/script";
import { firstName, welcomePath } from "@/lib/merchant-guide/welcome-path";
import { cn } from "@/lib/utils";
import { useCoversPageFilm } from "@/components/first-run/film";
import { GuideCaption } from "./guide-caption";
import { GuideSoundButton } from "./guide-sound-button";
import { GuideTiles } from "./guide-tiles";
import { useGuideVoice } from "./use-guide-voice";
import type { GuideAnswers } from "@/lib/merchant-guide/progress";

type Channel = NonNullable<GuideAnswers["channel"]>;
type Team = "solo" | "staff";

/** The profile's name allows 80 characters. */
const NAME_MAX = 80;

const BASICS_ICONS: Record<FoundationStep, LucideIcon> = { shop: Store, product: Package, open: DoorOpen };

/**
 * First visit: the owner's own name (signup only knows the shop's, Ali 29 Nov),
 * two big taps that decide which later phases show (a shop till, a team), and
 * the steps drawn underneath, left to right, with one total time, growing as
 * they answer. What they sell is already asked by the store setup
 * wizard, so it isn't asked again here. «رجوع» on the first step brings this
 * card back with the answers kept.
 */
export function GuideWelcome({
    locale,
    soundOn,
    onToggleSound,
    onStart,
    saving,
    initialName,
    initial,
}: {
    locale: GuideLocale;
    soundOn: boolean;
    onToggleSound: () => void;
    onStart: (answers: GuideAnswers, name: string) => void;
    saving: boolean;
    /** The owner's real name when the app already knows it; empty asks for it. */
    initialName: string;
    /** The answers given before, when the merchant came back to change them. */
    initial?: GuideAnswers;
}) {
    const modalRef = useModalFocus<HTMLElement>(true);
    const { t } = useLanguage();
    const dir = useTextDir();
    useCoversPageFilm();
    const [name, setName] = useState(initialName);
    const [channel, setChannel] = useState<Channel | null>(initial?.channel ?? null);
    const [team, setTeam] = useState<Team | null>(initial?.staff === undefined ? null : initial.staff ? "staff" : "solo");
    const voice = useGuideVoice("welcome.hello", lineText("welcome.hello", locale), locale, soundOn);
    const owner = name.trim().replace(/\s+/g, " ");
    const ready = owner.length >= 2 && channel !== null && team !== null;

    const first = firstName(owner);
    const title = first ? t("guide.welcome.hi", { name: first }) : t("guide.welcome.title");
    const path = welcomePath({
        inShop: channel === null ? null : channel === "online_and_shop",
        staff: team === null ? null : team === "staff",
    });
    const stops = path.rows.map((row, i) => ({ ...row, kind: i === 0 ? ("first" as const) : row.added ? ("added" as const) : ("plain" as const) }));
    const [basics] = path.rows;
    /** One circle per row and one for the rest of «دليلك». */
    const columns = stops.length + 1;

    return (
        <div className="fixed inset-0 z-[47] grid place-items-center-safe overflow-y-auto bg-black/50 p-4" data-testid="merchant-guide-welcome">
            <div
                ref={modalRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="merchant-guide-welcome-title"
                className="merchant-guide-card grid w-full max-w-[560px] gap-4 rounded-2xl bg-[var(--card-bg)] p-6 text-foreground shadow-[0_30px_60px_-20px_rgba(0,0,0,0.6)]"
            >
                <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                        <span className="merchant-guide-mark" data-speaking={voice.speaking} aria-hidden="true">
                            <Compass className="h-5 w-5 text-[var(--nav-accent)]" />
                        </span>
                        <h2 id="merchant-guide-welcome-title" dir={dir} className="min-w-0 truncate text-xl font-bold" data-testid="merchant-guide-welcome-title">
                            {title}
                        </h2>
                    </div>
                    <GuideSoundButton soundOn={soundOn} speaking={voice.speaking} onToggle={onToggleSound} tone="light" />
                </div>
                <GuideCaption voice={voice} className="text-[15px] font-semibold" />

                <div className="grid gap-2">
                    <label htmlFor="merchant-guide-owner-name" dir={dir} className="text-left text-sm font-semibold">
                        {lineText("welcome.name", locale)}
                    </label>
                    <div className="relative">
                        <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                        <input
                            id="merchant-guide-owner-name"
                            data-testid="merchant-guide-owner-name"
                            dir={dir}
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            maxLength={NAME_MAX}
                            autoComplete="name"
                            placeholder={t("guide.welcome.namePlaceholder")}
                            className="h-12 w-full rounded-xl border-[1.5px] border-[var(--card-border)] bg-[var(--card-bg)] pl-10 pr-3 text-left text-base font-semibold placeholder:font-normal placeholder:text-muted-foreground focus:border-neutral-900 focus:outline-none focus:ring-4 focus:ring-[#E5243B]/15"
                        />
                    </div>
                    <p dir={dir} className="text-left text-xs text-muted-foreground">
                        {t("guide.welcome.nameHint")}
                    </p>
                </div>

                <div className="grid gap-2">
                    <p dir={dir} className="text-left text-sm font-semibold">{lineText("welcome.channel", locale)}</p>
                    <GuideTiles<Channel>
                        label={lineText("welcome.channel", locale)}
                        value={channel}
                        onChange={setChannel}
                        options={[
                            { id: "online", label: t("guide.welcome.online"), hint: t("guide.welcome.onlineHint"), icon: Globe },
                            { id: "online_and_shop", label: t("guide.welcome.onlineAndShop"), hint: t("guide.welcome.onlineAndShopHint"), icon: Store },
                        ]}
                    />
                </div>
                <div className="grid gap-2">
                    <p dir={dir} className="text-left text-sm font-semibold">{lineText("welcome.staff", locale)}</p>
                    <GuideTiles<Team>
                        label={lineText("welcome.staff", locale)}
                        value={team}
                        onChange={setTeam}
                        options={[
                            { id: "solo", label: t("guide.welcome.justMe"), hint: t("guide.welcome.justMeHint"), icon: User },
                            { id: "staff", label: t("guide.welcome.staff"), hint: t("guide.welcome.staffHint"), icon: Users },
                        ]}
                    />
                </div>

                <div
                    className="grid gap-4 rounded-xl border border-[var(--card-border)] bg-[var(--background)] p-4"
                    data-testid="merchant-guide-welcome-path"
                >
                    <div className="flex items-end justify-between gap-3">
                        <p dir={dir} className="text-left text-xs font-bold text-muted-foreground">
                            {t("guide.welcome.path")}
                        </p>
                        {/* Number and word in the reading order of the language: «13 دقيقة» reads from the right. */}
                        <p dir={dir} className="flex items-end gap-2" data-testid="merchant-guide-path-total">
                            <span className="text-[44px] font-extrabold leading-[0.8] tracking-[-0.04em] tabular-nums">
                                <span className="me-0.5 align-top text-2xl font-bold text-muted-foreground" aria-hidden="true">~</span>
                                {path.minutes}
                            </span>
                            <span dir={dir} className="grid text-left leading-tight">
                                <span className="text-sm font-bold">{t("guide.welcome.minutes", { count: path.minutes })}</span>
                                <span className="text-[11px] text-muted-foreground">{t("guide.welcome.allSteps")}</span>
                            </span>
                        </p>
                    </div>

                    <ol className="grid" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
                        {stops.map((row, i) => (
                            <li
                                key={row.id}
                                className={cn("relative grid content-start justify-items-center gap-1 px-1 text-center", row.added && "merchant-guide-path-in")}
                                data-testid={`merchant-guide-path-${row.id}`}
                            >
                                {/* The line from this circle to the next one: solid between the steps shown, dashed to the ones waiting in «دليلك». */}
                                <span
                                    key={i < stops.length - 1 ? `to-${stops[i + 1].id}` : "to-more"}
                                    className={cn(
                                        "merchant-guide-road-line absolute left-1/2 top-[15px] w-full",
                                        i < stops.length - 1 ? "h-[3px] rounded-full bg-neutral-900 dark:bg-white/60" : "border-t-2 border-dashed border-neutral-300 dark:border-white/30",
                                    )}
                                    aria-hidden="true"
                                />
                                <span
                                    className={cn(
                                        "relative grid h-8 w-8 place-items-center rounded-full text-[13px] font-extrabold tabular-nums",
                                        row.kind === "first"
                                            ? "bg-neutral-900 text-[var(--nav-accent)] ring-4 ring-neutral-900/10 dark:bg-(--nav-accent) dark:text-(--nav-accent-fg) dark:ring-white/10"
                                            : row.kind === "added"
                                              ? "border-2 border-neutral-900 bg-[#E5243B] text-white dark:border-white/60"
                                              : "border-2 border-neutral-900 bg-[var(--card-bg)] text-foreground dark:border-white/60",
                                    )}
                                    aria-hidden="true"
                                >
                                    {i + 1}
                                </span>
                                <span dir={dir} className="mt-1 text-xs font-bold leading-tight">{t(row.labelKey)}</span>
                                <span dir={dir} className="text-[11px] tabular-nums text-muted-foreground">
                                    {t("guide.list.minutes", { count: row.minutes })}
                                </span>
                                {row.added && (
                                    <span dir={dir} className="text-[10px] font-semibold leading-tight text-[#C81E32] dark:text-[#FF5A6E]">
                                        {t("guide.welcome.added")}
                                    </span>
                                )}
                            </li>
                        ))}
                        {/* The rest of «دليلك», numbered like the others and lighter: it waits until the merchant wants it. */}
                        <li className="grid content-start justify-items-center gap-1 px-1 text-center" data-testid="merchant-guide-path-more">
                            {/* Raised like the other circles, so the dashed line ends under it, not across its number (Ali, 16 Dec). */}
                            <span
                                className="relative grid h-8 w-8 place-items-center rounded-full border-2 border-neutral-300 bg-[var(--card-bg)] text-[13px] dark:border-white/30 font-extrabold tabular-nums text-muted-foreground"
                                aria-hidden="true"
                            >
                                {columns}
                            </span>
                            <span dir={dir} className="mt-1 text-xs font-bold leading-tight">{t("guide.welcome.inGuide")}</span>
                            <span dir={dir} className="text-[11px] tabular-nums text-muted-foreground">{t("guide.welcome.moreSteps", { count: path.more })}</span>
                            <span dir={dir} className="text-[10px] font-semibold leading-tight text-muted-foreground">{t("guide.welcome.whenever")}</span>
                        </li>
                    </ol>

                    {/* The three basics, hanging from circle 1 (Ali, 29 Nov: tidy). */}
                    <div className="relative rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-1.5" data-testid="merchant-guide-path-basics-steps">
                        <span
                            className="absolute -top-[6px] h-2.5 w-2.5 rotate-45 border-l border-t border-[var(--card-border)] bg-[var(--card-bg)]"
                            style={{ left: `calc(${50 / columns}% - 5px)` }}
                            aria-hidden="true"
                        />
                        <ol className="grid divide-y divide-[var(--card-border)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                            {basics.steps.map((step) => {
                                const Icon = BASICS_ICONS[step.id];
                                return (
                                    <li key={step.id} className="flex min-w-0 items-center gap-2 px-2 py-1.5" data-testid={`merchant-guide-basics-step-${step.id}`}>
                                        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[var(--background)]" aria-hidden="true">
                                            <Icon className="h-3.5 w-3.5" />
                                        </span>
                                        <span dir={dir} className="min-w-0 text-left text-xs font-semibold leading-tight">
                                            {t(step.labelKey)}
                                        </span>
                                    </li>
                                );
                            })}
                        </ol>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <button
                        type="button"
                        disabled={!ready || saving}
                        onClick={() => {
                            if (ready && channel && team) onStart({ channel, staff: team === "staff" }, owner);
                        }}
                        data-testid="merchant-guide-start"
                        className="h-12 shrink-0 rounded-xl bg-[#E5243B] px-7 text-sm font-bold text-white hover:brightness-95 disabled:bg-neutral-900 disabled:text-white disabled:opacity-40 dark:disabled:bg-neutral-700 dark:disabled:text-neutral-300 dark:disabled:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900"
                    >
                        {t("guide.welcome.start")}
                    </button>
                    <p className="flex min-w-[12rem] flex-1 items-center gap-2 text-xs text-muted-foreground">
                        <Captions className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span dir={dir} className="flex-1 text-left">
                            {t("guide.welcome.voiceNote")}
                        </span>
                    </p>
                </div>
            </div>
        </div>
    );
}

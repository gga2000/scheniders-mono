"use client";

import { Check, Clock, MessageCircle, X } from "lucide-react";
import { HILL_TONES } from "@scheniders/ui/hill-chart";
import { balooArabic, FERMI_DISPLAY } from "@/app/fonts/baloo";
import { cn, formatIQD } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { TopupPaymentDetails, TopupRequest } from "@/hooks/use-wallet-topup";

/** The climb, and its three stops on it, in percent of the picture. */
const RIDGE = "M0,86 C6,86 9,80 16.7,80 S38,62 50,62 S72,44 83.3,44 S95,40 100,40";
const STOPS = [{ x: 16.7, y: 80 }, { x: 50, y: 62 }, { x: 83.3, y: 44 }] as const;

/**
 * Where a payment is, as a climb with three stops (Ali's vote, 24 Dec): the
 * receipt arrived, our team checks it, the shop is open again or the money is
 * in the wallet. The white line reaches as far as the receipt did and the gold
 * stop is where it is now. A refused receipt stops at the check, with the
 * team's reason and the way to send it again.
 */
export function PaymentTrack({
    request,
    opensShop,
    details,
    onSendAgain,
    className,
}: {
    request: TopupRequest;
    /** The shop is locked: its end is the shop open, else the money in the wallet. */
    opensShop: boolean;
    details: Pick<TopupPaymentDetails, "working_hours" | "support_whatsapp"> | null;
    onSendAgain: () => void;
    className?: string;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const refused = request.outcome === "rejected";
    const at = request.outcome === "approved" ? 2 : 1;
    const look = HILL_TONES[refused ? "night" : "red"];
    const words = [t("track.received"), t(refused ? "track.refused" : "track.checking"), t(opensShop ? "track.open" : "track.added")];
    const whatsapp = details?.support_whatsapp?.replace(/\D/g, "") || null;
    const line = { fill: "none", stroke: look.line, strokeWidth: 4, vectorEffect: "non-scaling-stroke" } as const;

    return (
        <section
            aria-label={t("track.label")}
            data-testid="payment-track"
            data-state={request.outcome ?? "pending"}
            className={cn(balooArabic.variable, "overflow-hidden rounded-[28px] border border-(--card-border) bg-(--card-bg)", className)}
        >
            <div className="relative h-52 text-white" style={{ background: look.sky }}>
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
                    <path d={`${RIDGE} L100,100 0,100Z`} fill={look.hill} />
                    <path d={RIDGE} {...line} strokeOpacity={0.3} />
                    <svg width={STOPS[at].x} height="100">
                        <path d={RIDGE} {...line} />
                    </svg>
                </svg>
                <ol>
                    {STOPS.map((stop, i) => {
                        const here = i === at;
                        const Icon = !here ? Check : refused ? X : at === 2 ? Check : Clock;
                        return (
                            <li key={i} aria-current={here ? "step" : undefined} className="absolute w-[32%] -translate-x-1/2" style={{ left: `${stop.x}%`, top: `${stop.y}%` }}>
                                <span
                                    dir={dir}
                                    className={cn(FERMI_DISPLAY, "absolute inset-x-0 text-center leading-tight", here ? "bottom-7 text-2xl font-extrabold" : "bottom-6 text-lg font-bold", i > at && "text-white/60")}
                                >
                                    {words[i]}
                                </span>
                                <span
                                    key={`${i}:${at}:${refused}`}
                                    className={cn(
                                        "absolute left-1/2 top-0 grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full",
                                        here ? "h-10 w-10 animate-pop-in" : i < at ? "h-7 w-7" : "h-5 w-5 ring-[3px] ring-inset ring-white/50",
                                    )}
                                    style={{ background: i > at ? look.hill : here && !refused ? look.mark : look.line, color: HILL_TONES.red.hill }}
                                >
                                    {i <= at && <Icon className={here ? "h-5 w-5" : "h-4 w-4"} strokeWidth={3} aria-hidden="true" />}
                                </span>
                            </li>
                        );
                    })}
                </ol>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 px-5 py-4">
                <div className="min-w-0 space-y-0.5 text-left">
                    <p className="text-sm font-semibold text-foreground">
                        <bdi>{formatIQD(request.amount_iqd)}</bdi> · {t(`billing.method.${request.method}`)}
                    </p>
                    {refused ? (
                        request.reject_reason && <p dir={dir} className="text-left text-sm text-red-700 dark:text-red-300">{t("billing.requests.reason", { reason: request.reject_reason })}</p>
                    ) : at === 1 && (
                        <p dir={dir} className="text-left text-sm text-muted-foreground">
                            {t("track.when")}
                            {details?.working_hours && <span className="block text-xs">{t("billing.topup.hours", { hours: details.working_hours })}</span>}
                        </p>
                    )}
                </div>
                {refused ? (
                    <button type="button" onClick={onSendAgain} className="inline-flex h-11 items-center rounded-full bg-[#E5243B] px-6 text-sm font-bold text-white hover:brightness-110">
                        <span dir={dir}>{t("billing.requests.sendAgain")}</span>
                    </button>
                ) : whatsapp && (
                    <a
                        href={`https://wa.me/${whatsapp}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-10 items-center gap-1.5 rounded-full border border-(--card-border) px-4 text-sm font-medium text-foreground hover:bg-muted/40"
                    >
                        <MessageCircle className="h-4 w-4" aria-hidden="true" />
                        <span dir={dir}>{t("billing.topup.whatsapp")}</span>
                    </a>
                )}
            </div>
        </section>
    );
}

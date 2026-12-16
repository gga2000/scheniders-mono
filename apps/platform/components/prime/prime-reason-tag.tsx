"use client";

import { Ban, Banknote, CalendarClock, CircleHelp, MapPin, PackageCheck, PackageX, PhoneMissed, PhoneOff, ShieldBan, UserX, type LucideIcon } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { PrimeShipmentView } from "@/lib/prime/chip-state";
import { primeReasonIsUnknownCode, primeReasonLabel } from "@/lib/prime/reasons";
import { primeReasonNote } from "@/lib/prime/track";
import { cn } from "@/lib/utils";

/** One picture per reason Prime gives, so a row says «الهاتف مغلق» at a glance. */
const REASON_ICON: Readonly<Record<string, LucideIcon>> = {
    CLS: PhoneOff,
    PHONE_NOT_INSERVICE: PhoneOff,
    NO_WE: PhoneOff,
    NO_ANSWER: PhoneMissed,
    DENIED: Ban,
    DENIEDARRIVAL: Ban,
    CUST_REFUSED: Ban,
    AWAY_NOONETO_RCV: UserX,
    CUST_NOT_AVAILABLE: UserX,
    WILL_RCV_LATERFROMSNDR: CalendarClock,
    RCV_DIFFERENT_STATE: MapPin,
    RCV_DIFFERENT_FDE: MapPin,
    PRICE_DIFF: Banknote,
    NOT_CORRECT_SIZE: PackageX,
    ITMS_RCV_ALREADY: PackageCheck,
    BLOC_K: ShieldBan,
};

/** Reasons that mean the customer will not take it: red. The rest (phone off, another day) wait: amber. */
const LOSING = new Set(["DENIED", "DENIEDARRIVAL", "CUST_REFUSED", "BLOC_K", "ITMS_RCV_ALREADY"]);

/** The raw reason Prime sent for the parcel's current state, or null when it gave none. */
function rawReason(view: PrimeShipmentView): string | null {
    const note = primeReasonNote(view);
    if (!note?.reason) return null;
    return (view.returnReason ?? view.postponeReason)?.trim() || null;
}

/**
 * Prime's reason as a small tag with its icon, in Arabic. A code we have no
 * label for yet says «سبب ما نعرفه» instead of showing Prime's code
 * (round 1 fault: ST_NOT_AVAILABLE in the middle of an Arabic row).
 */
export function PrimeReasonTag({ view }: { view: PrimeShipmentView }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const raw = rawReason(view);
    if (!raw) return null;
    const unknown = primeReasonIsUnknownCode(raw);
    const Icon = REASON_ICON[raw] ?? CircleHelp;
    return (
        <span
            data-prime-reason={raw}
            dir={dir}
            title={unknown ? raw : undefined}
            className={cn(
                "inline-flex h-[22px] max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 text-[11px] font-semibold",
                LOSING.has(raw) ? "bg-[#FBEAE8] text-[#8F1D13] dark:bg-rose-500/15 dark:text-rose-200" : "bg-[#FEF3E2] text-[#8A4B00] dark:bg-amber-400/15 dark:text-amber-200",
            )}
        >
            <Icon aria-hidden="true" className="h-3 w-3 shrink-0" />
            <span className="truncate">{unknown ? t("prime.reason.unknown") : primeReasonLabel(raw)}</span>
        </span>
    );
}

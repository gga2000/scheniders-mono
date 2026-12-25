import {
    Archive, Bell, CalendarClock, Copy, Flag, Flame, FlaskConical, Gift, MessageSquareWarning, PackageOpen, PhoneOff,
    Repeat, ShieldAlert, Store, Trash2, TriangleAlert, Truck, Undo2, UserCheck, UserRound, type LucideIcon,
} from "lucide-react";
import type { PhoneMark, PhoneMarkId, PhoneMarkTone } from "@/lib/orders/phone-marks";
import { cn } from "@/lib/utils";

export const MARK_ICONS: Record<PhoneMarkId, LucideIcon> = {
    trashed: Trash2,
    archived: Archive,
    urgent: Flame,
    important: Flag,
    reply: MessageSquareWarning,
    delivery: TriangleAlert,
    risk: ShieldAlert,
    duplicate: Copy,
    store: TriangleAlert,
    number: PhoneOff,
    unsent: MessageSquareWarning,
    selfConfirm: UserCheck,
    followUp: Bell,
    scheduled: CalendarClock,
    refunded: Undo2,
    replacement: Repeat,
    practice: FlaskConical,
    courier: Truck,
    shop: Store,
    customer: UserRound,
    gift: Gift,
    openBox: PackageOpen,
    freeDelivery: Truck,
};

/** On a card, and on the ink top of an open order. */
const TONES: Record<"card" | "ink", Record<PhoneMarkTone, string>> = {
    card: {
        danger: "bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-200",
        warn: "bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-200",
        info: "bg-blue-100 text-blue-900 dark:bg-blue-400/15 dark:text-blue-200",
        calm: "bg-foreground/[0.06] text-foreground",
        practice: "border-2 border-dashed border-purple-500 text-purple-800 dark:border-purple-400 dark:text-purple-200",
    },
    ink: {
        danger: "bg-red-600 text-white",
        warn: "bg-amber-400 text-amber-950",
        info: "bg-blue-200 text-blue-950",
        calm: "bg-white/12 text-white",
        practice: "bg-purple-200 text-purple-950",
    },
};

const SIZES = {
    card: "h-7 gap-1 px-2.5 text-[13px] [&_svg]:h-3.5 [&_svg]:w-3.5",
    ink: "h-8 gap-1.5 px-3 text-[14px] [&_svg]:h-4 [&_svg]:w-4",
};

interface OrderMarksProps {
    marks: readonly PhoneMark[];
    on: keyof typeof TONES;
    /** Show this many and count the rest. */
    max?: number;
}

/** What is special about an order, one short pill each (lib/orders/phone-marks). */
export function OrderMarks({ marks, on, max = marks.length }: OrderMarksProps) {
    const pill = (tone: PhoneMarkTone) => cn("inline-flex max-w-full items-center whitespace-nowrap rounded-full font-bold [&_svg]:shrink-0", SIZES[on], TONES[on][tone]);
    const rest = marks.length - max;
    return (
        <>
            {marks.slice(0, max).map(({ id, tone, text }) => {
                const Icon = MARK_ICONS[id];
                return (
                    <span key={`${id}-${text}`} data-mark={id} className={pill(tone)}>
                        <Icon aria-hidden="true" />
                        <span className="truncate">{text}</span>
                    </span>
                );
            })}
            {rest > 0 && <bdi className={pill("calm")}>+{rest}</bdi>}
        </>
    );
}

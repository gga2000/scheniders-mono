import {
    Archive, Bell, CalendarClock, Copy, Flag, Flame, FlaskConical, Gift, MessageSquareWarning, PackageOpen, PhoneOff,
    Repeat, ShieldAlert, Store, Trash2, TriangleAlert, Truck, Undo2, UserCheck, UserRound, type LucideIcon,
} from "lucide-react";
import { PHONE_MARK_COLOURS, type PhoneMark, type PhoneMarkId, type PhoneMarkTone } from "@/lib/orders/phone-marks";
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

const PILL = "inline-flex max-w-full items-center whitespace-nowrap rounded-full font-bold [&_svg]:shrink-0";
/** A mark's shape on a card, and on the ink top of an open order. */
export const MARK_SHAPES = {
    card: `${PILL} h-7 gap-1 px-2.5 text-[13px] [&_svg]:h-3.5 [&_svg]:w-3.5`,
    ink: `${PILL} h-8 gap-1.5 px-3 text-[14px] [&_svg]:h-4 [&_svg]:w-4`,
};

interface OrderMarksProps {
    marks: readonly PhoneMark[];
    on: keyof typeof MARK_SHAPES;
    /** «+2»: marks that are not shown. */
    more?: string;
}

/** What is special about an order, one short pill each (lib/orders/phone-marks). */
export function OrderMarks({ marks, on, more }: OrderMarksProps) {
    const pill = (tone: PhoneMarkTone) => cn(MARK_SHAPES[on], PHONE_MARK_COLOURS[on][tone]);
    return (
        <>
            {marks.map(({ id, tone, text }) => {
                const Icon = MARK_ICONS[id];
                return (
                    <span key={`${id}-${text}`} data-mark={id} className={pill(tone)}>
                        <Icon aria-hidden="true" />
                        <span className="truncate">{text}</span>
                    </span>
                );
            })}
            {more && <bdi className={pill("calm")}>{more}</bdi>}
        </>
    );
}

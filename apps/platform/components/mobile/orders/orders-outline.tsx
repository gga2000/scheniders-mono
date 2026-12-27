"use client";

import { ChevronDown, Package, Phone } from "lucide-react";
import { PhoneLine, phoneRow } from "@/components/mobile/shell/phone-line";
import { PHONE_LOOK } from "@/components/mobile/shell/phone-look";
import { WorkLine } from "@/components/mobile/shell/work-line";
import { WhatsAppGlyph } from "@/components/orders/auto-send/whatsapp-glyph";
import { useLanguage } from "@/hooks/use-language";
import { FIRST_PHONE_ROWS } from "@/lib/boot/first-text";
import { cn } from "@/lib/utils";
import { DAY_HEADING, DayHeadingFrame, ORDER_CARD, OrderCardFrame, OrderCardMarks } from "./order-card-frame";
import { FirstIcon, OrderIconSet } from "./order-icon-set";
import { MARK_SHAPES } from "./order-marks";
import { OrdersGap } from "./orders-gap";
import { RUN_STRIP } from "./run/run-strip";

/** An order card with a line of the first text in each place (lib/boot/first-phone-orders.ts). Only the call works before the page is awake. */
function FirstCard() {
    const { t } = useLanguage();
    return (
        <OrderCardFrame
            photo={(
                <span className={cn(ORDER_CARD.photo, "group-data-[filled~=lost]/line:opacity-60 group-data-[filled~=lost]/line:grayscale")}>
                    <Package className="h-6 w-6" aria-hidden="true" />
                    {/* eslint-disable-next-line @next/next/no-img-element -- filled before React is here, with the srcset the card asks for */}
                    <img data-line="photo" data-into="srcset" alt="" suppressHydrationWarning className="absolute inset-0 hidden h-full w-full bg-(--card-bg) object-cover [&[srcset]]:block" />
                </span>
            )}
            name={<PhoneLine field="name" className={ORDER_CARD.name} />}
            amount={<PhoneLine field="amount" colour="amountColour" className={ORDER_CARD.amount} />}
            product={(
                <>
                    <PhoneLine field="product" className={ORDER_CARD.product} />
                    <PhoneLine field="quantity" className={ORDER_CARD.chip} />
                    <PhoneLine field="others" className={ORDER_CARD.chip} />
                </>
            )}
            age={<PhoneLine field="age" />}
            place={<PhoneLine field="place" className={ORDER_CARD.place} />}
            number={(
                <>
                    <span data-colour="adColour" className="contents" suppressHydrationWarning><FirstIcon field="adIcon" className="h-3.5 w-3.5" /></span>
                    <PhoneLine field="number" className={ORDER_CARD.number} />
                </>
            )}
            marks={(
                <OrderCardMarks className="hidden group-data-[filled~=marks]/line:flex">
                    {[0, 1, 2].map((index) => (
                        <span key={index} data-colour={`mark${index}Colour`} suppressHydrationWarning className={cn(MARK_SHAPES.card, "has-[[data-line]:empty:not(use)]:hidden")}>
                            <FirstIcon field={`mark${index}Icon`} className="" />
                            <PhoneLine field={`mark${index}`} />
                        </span>
                    ))}
                    <PhoneLine field="moreMarks" colour="moreColour" className={MARK_SHAPES.card} />
                </OrderCardMarks>
            )}
            status={(
                <span data-colour="statusColour" suppressHydrationWarning className={ORDER_CARD.status}>
                    <FirstIcon field="statusIcon" className="h-4 w-4" />
                    <PhoneLine field="status" />
                    <ChevronDown className="h-4 w-4 shrink-0 opacity-60" aria-hidden="true" />
                </span>
            )}
            reach={(
                <>
                    <a data-line="tel" data-into="href" suppressHydrationWarning aria-label={t("phone.orders.call")} className={cn(ORDER_CARD.call, "not-[[href]]:hidden")}>
                        <Phone className="h-5 w-5" aria-hidden="true" />
                    </a>
                    <span className={cn(ORDER_CARD.whatsapp, "group-data-[filled~=nophone]/line:hidden")}>
                        <WhatsAppGlyph className="h-6 w-6" />
                        <PhoneLine field="contacts" className={ORDER_CARD.contacts} />
                    </span>
                </>
            )}
        />
    );
}

/**
 * The phone's orders before the page has them: grey cards, each turning into
 * the order, or the day over it, that will stand there, and the strip of
 * orders to call. With no order in these days it says that instead.
 */
export function OrdersOutline({ onAllDays }: { onAllDays: () => void }) {
    return (
        <div {...phoneRow("list")} aria-busy="true" data-testid="phone-orders-loading" className="group/list">
            <OrderIconSet />
            <div {...phoneRow("run")} className="px-4 pb-3 not-data-filled:hidden">
                <div className={RUN_STRIP} style={{ background: PHONE_LOOK.ink }}>
                    <WorkLine count={<PhoneLine field="count" />} label={<PhoneLine field="label" />} action={<PhoneLine field="action" />} gold />
                </div>
            </div>
            <div className="flex flex-col gap-3 px-4 pb-5 group-data-[filled=none]/list:hidden group-data-[filled=noOrders]/list:hidden">
                {Array.from({ length: FIRST_PHONE_ROWS }, (_, index) => (
                    // Once the list is known, a row it does not reach takes no room.
                    <div key={index} {...phoneRow(`row-${index}`)} className="group/line group-data-filled/list:not-data-filled:hidden">
                        <div className="h-[156px] animate-pulse rounded-[26px] bg-(--card-bg) group-data-filled/line:hidden" />
                        <div className="hidden group-data-[filled~=order]/line:block"><FirstCard /></div>
                        <div className="hidden group-data-[filled=heading]/line:block">
                            <DayHeadingFrame name={<PhoneLine field="day" className={DAY_HEADING.name} />} count={<PhoneLine field="count" className={DAY_HEADING.count} />} />
                        </div>
                    </div>
                ))}
            </div>
            <div className="hidden group-data-[filled=none]/list:block"><OrdersGap gap={{ is: "period" }} onAllDays={onAllDays} /></div>
            <div className="hidden group-data-[filled=noOrders]/list:block"><OrdersGap gap={{ is: "noOrders" }} onAllDays={onAllDays} /></div>
        </div>
    );
}

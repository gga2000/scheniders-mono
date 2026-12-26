"use client";

import { Ban, Banknote, ChartNoAxesColumn, CloudAlert, MapPin, MoreHorizontal, NotebookPen, Phone, Plus, ShieldCheck } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { governorateLabel } from "@scheniders/shared";
import { balooArabic, balooDigits } from "@/app/fonts/baloo";
import { CreditButton } from "@/components/customers/credit/credit-button";
import { CustomerBlockAction } from "@/components/customers/customer-block-action";
import { CustomerQuickActions } from "@/components/customers/customer-quick-actions";
import { CustomerStatusFlags } from "@/components/customers/customer-status-flags";
import { QuietLink } from "@/components/layout/quiet-link";
import { InkHead, INK_ROUND, usePastName } from "@/components/mobile/shell/ink-head";
import { COMPUTER_FIELDS } from "@/components/mobile/shell/computer-fields";
import { PhoneActionRow, PhoneActionSheet } from "@/components/mobile/shell/phone-action-sheet";
import { DOCK_GOLD, goldStyle, PhoneDock } from "@/components/mobile/shell/phone-dock";
import { PhoneEmpty } from "@/components/mobile/shell/phone-empty";
import { BIG_DIGITS, PHONE_DISPLAY, PHONE_LOOK } from "@/components/mobile/shell/phone-look";
import { PhoneSheet } from "@/components/mobile/shell/phone-sheet";
import { WhatsAppGlyph } from "@/components/orders/auto-send/whatsapp-glyph";
import { useCustomerProfile, type ProfileOrder } from "@/hooks/use-customer-profile";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useLoadFailureHint } from "@/hooks/use-load-failure-hint";
import { useOrderCrud } from "@/hooks/use-order-crud";
import { usePermission } from "@/hooks/use-permission";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { formatBaghdadDate, formatPhoneDisplay, monogram, toIraqE164 } from "@/lib/customer-format";
import { codVerdictKey, firstDeliveryPending, isBlockedCustomer } from "@/lib/customer-reliability";
import { fullCustomerHref } from "@/lib/customers/full-page";
import { orderUnitCount } from "@/lib/merge-order-items";
import { orderReceipt } from "@/lib/order-money";
import { getOrderStatusLabel, orderStatusTone } from "@/lib/order-status-labels";
import { PERMISSIONS } from "@/lib/permissions";
import { cn, formatCount, formatIQD } from "@/lib/utils";
import { PhoneCustomerOutline } from "./customer-outline";

const CreateOrderModal = dynamic(() => import("@/components/orders/create-order-modal").then((m) => m.CreateOrderModal), { ssr: false });

/** The orders that stand here; the rest open on the Orders tab. */
const SHOWN_ORDERS = 10;
/** How far the page scrolls before the name on the ink is gone. */
const NAME_GONE = 120;
/** How the verdict's band says it: red to stop, gold to ask first, quiet when all is well. */
const VERDICT = {
    blocked: "bg-[#d91f36] text-white",
    high: "bg-[#d91f36] text-white",
    caution: "bg-[#ffd29a] text-[#1d1715]",
    clean: "bg-white/12 text-white",
} as const;

/** One customer on a phone: may this be sent to them, how to reach them, and what they bought. */
export function PhoneCustomerPage({ phone }: { phone: string }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const router = useRouter();
    const failureHint = useLoadFailureHint();
    const { can } = usePermission();
    const canEdit = can(PERMISSIONS.EDIT_CUSTOMERS);
    const insights = usePlanFeature("customers.insights");
    const { createOrder } = useOrderCrud();
    const { data: customer, error, refetch } = useCustomerProfile(phone);
    const past = usePastName(NAME_GONE);
    const [menu, setMenu] = useState(false);
    const [noting, setNoting] = useState(false);
    const [ordering, setOrdering] = useState(false);

    const goBack = () => {
        // Back to the list as it was left (search and view live in its URL).
        if (window.history.length > 1) router.back();
        else router.push("/customers");
    };

    if (!customer) {
        if (!error) return <PhoneCustomerOutline onBack={goBack} />;
        return (
            <div dir={dir} className={cn(balooArabic.variable, "min-h-dvh")}>
                <InkHead title={formatPhoneDisplay(phone)} name={formatPhoneDisplay(phone)} onBack={goBack} />
                <div className="px-4 pt-24">
                    <PhoneEmpty alert name="failed" icon={CloudAlert} title={t("phone.customer.loadFailed")} text={failureHint(error).hint} action={{ label: t("phone.home.retry"), onClick: () => void refetch() }} />
                </div>
            </div>
        );
    }

    const { reliability, orders, totalOrders, totalCompleted, notes, tags } = customer;
    const name = customer.name ?? formatPhoneDisplay(customer.phone);
    const blocked = isBlockedCustomer({ is_blacklisted: customer.isBlacklisted, risk_level: reliability?.risk_level ?? null, trust_tier: customer.trustTier });
    const risk = blocked ? "blocked" : insights.allowed ? reliability?.risk_level ?? null : null;
    const pending = firstDeliveryPending({ total_orders: totalOrders, completed_count: totalCompleted, last_order_status: orders[0]?.status });
    const place = [(customer.governorate && governorateLabel(customer.governorate, language)) || customer.governorate, customer.city].filter(Boolean).join(" · ");
    const e164 = toIraqE164(customer.phone);
    const pick = (run: () => void) => () => {
        setMenu(false);
        run();
    };

    return (
        <div dir={dir} data-testid="phone-customer" className={cn(balooArabic.variable, balooDigits.variable, "flex min-h-dvh flex-col")} style={{ background: PHONE_LOOK.ink }}>
            <InkHead
                title={past ? name : null}
                name={name}
                onBack={goBack}
                tools={<button type="button" onClick={() => setMenu(true)} aria-label={t("phone.customer.menu")} className={INK_ROUND}><MoreHorizontal aria-hidden="true" /></button>}
            />
            <div className="px-5 pb-5 pt-2 text-white">
                <div className="flex items-center gap-4">
                    <span className={cn(PHONE_DISPLAY, "grid h-[72px] w-[72px] shrink-0 place-items-center rounded-[24px] bg-white/12 text-[28px] font-bold")}>{customer.name ? monogram(customer.name) : <Phone className="h-7 w-7" aria-hidden="true" />}</span>
                    <div className="min-w-0 flex-1">
                        <p dir="auto" className={cn(PHONE_DISPLAY, "text-page-side line-clamp-2 text-[26px] font-bold leading-[1.25]")}>{name}</p>
                        {customer.name && <p className="text-[17px] font-semibold tabular-nums text-white/75"><bdi dir="ltr">{formatPhoneDisplay(customer.phone)}</bdi></p>}
                    </div>
                </div>
                {place && <p className="mt-3 flex items-center gap-2 text-[16px] font-medium text-white/85"><MapPin className="h-[18px] w-[18px] shrink-0 text-white/60" aria-hidden="true" /><bdi className="min-w-0 truncate">{place}</bdi></p>}
                {risk && totalOrders > 0 && (
                    <div className={cn("mt-4 flex items-center gap-3 rounded-[22px] px-4 py-3.5", VERDICT[risk])} data-risk={risk}>
                        {risk === "clean" ? <ShieldCheck className="h-6 w-6 shrink-0" aria-hidden="true" /> : <Ban className="h-6 w-6 shrink-0" aria-hidden="true" />}
                        <span className="min-w-0">
                            <b className="block text-[18px] font-extrabold leading-tight">{t(`customers.risk.${risk}`)}</b>
                            <span className="block text-[15px] font-medium leading-snug opacity-85">{t(codVerdictKey(risk, pending))}</span>
                        </span>
                    </div>
                )}
            </div>

            <div className="flex-1 space-y-6 rounded-t-[28px] bg-[var(--card-bg)] px-4 pt-4 text-foreground" style={{ paddingBottom: "calc(130px + env(safe-area-inset-bottom))" }}>
                <div className="grid grid-cols-3 gap-2">
                    <Figure label={t("customers.orders")} value={formatCount(totalOrders)} />
                    <Figure label={t("customers.stat.delivered")} value={formatCount(totalCompleted)} />
                    <Figure label={t("customers.table.success")} value={pending || totalOrders === 0 ? "—" : `${Math.round(customer.deliverySuccessRate)}%`} />
                    <div className="col-span-3 flex min-h-[64px] items-center gap-3 rounded-[24px] bg-foreground/[0.045] px-4">
                        <Banknote className="h-5 w-5 shrink-0 text-[var(--foreground-muted)]" aria-hidden="true" />
                        <span className="flex-1 text-[15px] font-bold text-[var(--foreground-muted)]">{t("phone.customer.spent")}</span>
                        <bdi className={cn(BIG_DIGITS, "text-[24px] font-bold")}>{formatIQD(customer.totalSpent)}</bdi>
                    </div>
                </div>
                {reliability && <CustomerStatusFlags customer={reliability} className="-mt-3 gap-2 px-1 empty:hidden [&>span]:px-3 [&>span]:py-1.5 [&>span]:text-[14px]" />}

                {(notes.length > 0 || tags.length > 0 || canEdit) && (
                    <Block title={t("customers.drawer.tagsNotes")} aside={canEdit && <AsideButton onClick={() => setNoting(true)}><Plus aria-hidden="true" />{t("phone.customer.add")}</AsideButton>}>
                        {tags.length > 0 && <div className="flex flex-wrap gap-2 pb-2">{tags.map((tag) => <span key={tag.id} className="rounded-full bg-foreground/[0.06] px-3.5 py-2 text-[15px] font-bold"><bdi>{tag.name}</bdi></span>)}</div>}
                        {notes.map((note) => (
                            <p key={note.id} dir="auto" className="mb-2 whitespace-pre-wrap wrap-break-word rounded-[20px] bg-foreground/[0.045] px-4 py-3 text-start text-[16px] leading-relaxed">{note.note}</p>
                        ))}
                        {notes.length === 0 && tags.length === 0 && <p className="px-1 text-[15px] text-[var(--foreground-muted)]">{t("customers.profile.noNotes")}</p>}
                    </Block>
                )}

                <Block title={t("customers.profile.orderHistory")}>
                    {orders.length === 0 ? <p className="px-1 text-[15px] text-[var(--foreground-muted)]">{t("customers.orders.noOrders")}</p> : (
                        <ul className="divide-y divide-[var(--card-border)] overflow-hidden rounded-[24px] bg-foreground/[0.045]">
                            {orders.slice(0, SHOWN_ORDERS).map((order) => <OrderRow key={order.id} order={order} />)}
                            {orders.length > SHOWN_ORDERS && (
                                <li><QuietLink href={`/orders?search=0${customer.phone}`} className="flex min-h-[58px] items-center justify-center px-4 text-[16px] font-bold active:bg-foreground/[0.05]">{t("phone.customer.allOrders", { count: totalOrders })}</QuietLink></li>
                            )}
                        </ul>
                    )}
                </Block>

                <div className="flex flex-wrap gap-2">
                    <CreditButton to={{ phone: customer.phone, name: customer.name ?? "" }} iconClassName="h-5 w-5" className="inline-flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-[20px] bg-foreground/[0.06] px-4 text-[16px] font-bold" />
                    <CustomerBlockAction phone={customer.phone} name={name} isBlacklisted={customer.isBlacklisted} className="min-h-[54px] flex-1 rounded-[20px] px-4 text-[16px] font-bold [&_svg]:h-5 [&_svg]:w-5" />
                </div>
            </div>

            <PhoneDock dir={dir} className="fixed inset-x-0 bottom-0 z-40 ring-1 ring-white/10" data-testid="phone-customer-dock">
                <div className="flex gap-2">
                    <a href={`tel:+${e164}`} aria-label={t("phone.orders.call")} className="grid h-[62px] w-[68px] shrink-0 place-items-center rounded-[22px] bg-white/12 text-white active:scale-95"><Phone className="h-6 w-6" aria-hidden="true" /></a>
                    <a href={`https://wa.me/${e164}`} target="_blank" rel="noopener noreferrer" aria-label={t("customers.actions.whatsapp")} className="grid h-[62px] w-[68px] shrink-0 place-items-center rounded-[22px] bg-[#25d366] text-[#08341a] active:scale-95 [&_svg]:h-7 [&_svg]:w-7"><WhatsAppGlyph /></a>
                    {blocked ? <p className="grid min-w-0 flex-1 place-items-center rounded-[22px] bg-white/[0.06] px-3 text-center text-[16px] font-bold text-white/75">{t("customers.codRisk.blocked")}</p>
                        : <button type="button" onClick={() => setOrdering(true)} className={DOCK_GOLD} style={goldStyle}><Plus aria-hidden="true" />{t("customers.drawer.newOrder")}</button>}
                </div>
            </PhoneDock>

            <PhoneActionSheet open={menu} onClose={() => setMenu(false)} title={t("phone.customer.menu")}>
                {canEdit && <PhoneActionRow icon={<NotebookPen />} label={t("customers.drawer.tagsNotes")} onClick={pick(() => setNoting(true))} />}
                <PhoneActionRow icon={<ChartNoAxesColumn />} label={t("customers.drawer.openFull")} hint={t("phone.customer.fullHint")} onClick={pick(() => router.push(fullCustomerHref(phone)))} />
            </PhoneActionSheet>
            <PhoneSheet open={noting} onClose={() => setNoting(false)} title={t("customers.drawer.tagsNotes")} data-testid="phone-customer-notes">
                <div className={cn(COMPUTER_FIELDS, "[&_button]:min-h-11 [&_input]:min-h-12")}><CustomerQuickActions phone={customer.phone} /></div>
            </PhoneSheet>
            {ordering && (
                <CreateOrderModal
                    open
                    onClose={() => setOrdering(false)}
                    onCreate={createOrder}
                    initialData={{
                        customer_name: customer.name ?? undefined,
                        phone: `0${customer.phone}`,
                        secondary_phone: customer.secondaryPhone ?? undefined,
                        city: customer.city ?? undefined,
                        governorate_code: customer.governorate ?? undefined,
                        address_details: customer.addressDetails ?? undefined,
                    }}
                />
            )}
        </div>
    );
}

function Figure({ label, value }: { label: string; value: string }) {
    return (
        <div className="rounded-[24px] bg-foreground/[0.045] px-3.5 pb-3 pt-3">
            <bdi className={cn(BIG_DIGITS, "block text-page-side text-[30px] font-bold leading-none")}>{value}</bdi>
            <span className="mt-1.5 block text-[13px] font-bold leading-tight text-[var(--foreground-muted)]">{label}</span>
        </div>
    );
}

function Block({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
    return (
        <section>
            <div className="flex min-h-11 items-center justify-between gap-3 px-1 pb-1.5"><h2 className={cn(PHONE_DISPLAY, "text-[20px] font-bold")}>{title}</h2>{aside}</div>
            {children}
        </section>
    );
}

function AsideButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
    return <button type="button" onClick={onClick} className="flex min-h-11 items-center gap-1.5 rounded-full bg-foreground/[0.06] px-4 text-[15px] font-bold active:scale-[0.97] [&_svg]:h-4 [&_svg]:w-4">{children}</button>;
}

function OrderRow({ order }: { order: ProfileOrder }) {
    const { t, language } = useLanguage();
    const units = orderUnitCount(Array.isArray(order.items) ? order.items : null);
    return (
        <li>
            <QuietLink href={`/orders?search=${encodeURIComponent(order.order_id)}`} className="flex min-h-[72px] items-center gap-3 px-4 py-3 active:bg-foreground/[0.05]" data-testid="phone-customer-order">
                <span className="min-w-0 flex-1">
                    <bdi className="block text-[18px] font-extrabold tabular-nums">{formatIQD(orderReceipt(order).total)}</bdi>
                    <span className="block truncate text-[14px] font-medium text-[var(--foreground-muted)]">{[formatBaghdadDate(order.created_at, language), units !== null && t("phone.customer.pieces", { count: units })].filter(Boolean).join(" · ")}</span>
                </span>
                <span className={cn("shrink-0 rounded-full px-3 py-1.5 text-[14px] font-bold", orderStatusTone(order.status))}>{getOrderStatusLabel(order.status, language, !!order.is_return)}</span>
            </QuietLink>
        </li>
    );
}

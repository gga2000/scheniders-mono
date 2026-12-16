"use client";

import { useState, type ReactNode } from "react";
import { CalendarDays, Layers, Lock, Package, Percent, Plus, Store, Tag, Truck, X } from "lucide-react";
import { IRAQ_GOVERNORATES, type GovernorateCode } from "@scheniders/shared";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { useSaveProductGroup } from "@/hooks/use-offer-builder";
import { isDeliveryReward, type OfferDraft, type ProductGroupRow, type RewardKind, type ScopeKind } from "@/lib/offers/builder-model";
import { conditionWords, rewardWords, scopeWords, whenWords } from "@/lib/offers/builder-words";
import { parseAmount, type OfferProduct } from "@/lib/offers/offers-view";
import { cn } from "@/lib/utils";
import { FIELD, PRIMARY_BTN, ProductThumb, QUIET_BTN } from "../offers-ui";
import { ProductSearch } from "../product-search";

type Part = "scope" | "cond" | "reward" | "when";

interface Props {
    draft: OfferDraft;
    onChange: (next: OfferDraft) => void;
    products: readonly OfferProduct[];
    names: ReadonlyMap<string, string>;
    groups: readonly ProductGroupRow[];
    readOnly: boolean;
}

/** A part of the sentence: a yellow marker you tap to change it. */
function Slot({ icon, active, onClick, children, testId, muted }: { icon: ReactNode; active: boolean; onClick: () => void; children: ReactNode; testId: string; muted?: boolean }) {
    return (
        <button
            type="button"
            onClick={onClick}
            data-testid={testId}
            aria-expanded={active}
            className={cn(
                "mx-0.5 inline-flex items-center gap-1.5 rounded-xl px-2.5 py-0.5 align-baseline font-bold transition-[background-color,box-shadow,transform] duration-150 active:scale-[0.98]",
                muted
                    ? "border border-dashed border-[var(--card-border)] text-muted hover:text-foreground"
                    : "bg-[#EFFF00] text-[#121212] shadow-[inset_0_-3px_0_rgba(18,18,18,0.12)] hover:shadow-[inset_0_-3px_0_rgba(18,18,18,0.3)]",
                active && "ring-2 ring-[var(--ink)] ring-offset-2 ring-offset-[var(--card-bg)] dark:ring-[#EFFF00]",
            )}
        >
            <span className="opacity-70 [&_svg]:h-[0.8em] [&_svg]:w-[0.8em]" aria-hidden="true">
                {icon}
            </span>
            {children}
        </button>
    );
}

/** One choice in a part's panel. */
function Choice({ on, onClick, icon, children, testId }: { on: boolean; onClick: () => void; icon?: ReactNode; children: ReactNode; testId?: string }) {
    return (
        <button
            type="button"
            onClick={onClick}
            data-testid={testId}
            aria-pressed={on}
            className={cn(
                "inline-flex h-10 items-center gap-2 rounded-2xl border px-4 text-sm font-semibold transition-colors",
                on ? "border-[var(--ink)] bg-[var(--ink)] text-white dark:border-[#EFFF00] dark:bg-[#EFFF00] dark:text-[#121212]" : "border-[var(--card-border)] text-foreground hover:border-[var(--ink)]",
            )}
        >
            {icon && <span className="[&_svg]:h-4 [&_svg]:w-4">{icon}</span>}
            {children}
        </button>
    );
}

function AmountField({ label, value, onChange, testId, suffix }: { label: string; value: number | null; onChange: (v: number | null) => void; testId: string; suffix?: string }) {
    const dir = useTextDir();
    return (
        <label className="flex flex-col gap-1.5 text-sm">
            <span className="text-left text-muted" dir={dir}>
                {label}
            </span>
            <span className="relative">
                <input
                    inputMode="numeric"
                    value={value === null ? "" : value.toLocaleString("en-US")}
                    onChange={(e) => onChange(e.target.value.trim() === "" ? null : parseAmount(e.target.value))}
                    className={cn(FIELD, "tabular-nums", suffix && "pr-12")}
                    data-testid={testId}
                />
                {suffix && <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-muted">{suffix}</span>}
            </span>
        </label>
    );
}

/**
 * The offer as one sentence: «لما الزبون يطلب [على شنو] و[بشرط] ياخذ [شنو]
 * [إيمتى]». Each yellow part opens its panel under the sentence.
 */
export function OfferSentence({ draft, onChange, products, names, groups, readOnly }: Props) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const [open, setOpen] = useState<Part | null>(null);
    const toggle = (p: Part) => setOpen((o) => (o === p ? null : p));
    const set = (patch: Partial<OfferDraft>) => onChange({ ...draft, ...patch });
    const delivery = isDeliveryReward(draft.rewardKind);
    const conds = delivery ? conditionWords(draft, t, language === "ar") : [];

    return (
        <div className="flex flex-col gap-5">
            <p className="text-left text-[26px] font-semibold leading-[2.3] tracking-[-0.01em] text-foreground" dir={dir} data-testid="ob-sentence">
                <span className="text-muted">{t("ob.s.when")} </span>
                <Slot icon={draft.scopeKind === "store" ? <Store /> : draft.scopeKind === "group" ? <Layers /> : <Package />} active={open === "scope"} onClick={() => toggle("scope")} testId="ob-slot-scope">
                    {scopeWords(draft, t, names, groups)}
                </Slot>
                {conds.map((c) => (
                    <span key={c}>
                        <span className="text-muted"> {t("ob.s.and")} </span>
                        <Slot icon={<Tag />} active={open === "cond"} onClick={() => toggle("cond")} testId="ob-slot-cond">
                            {c}
                        </Slot>
                    </span>
                ))}
                <span className="text-muted"> {t("ob.s.gets")} </span>
                <Slot icon={delivery ? <Truck /> : <Percent />} active={open === "reward"} onClick={() => toggle("reward")} testId="ob-slot-reward">
                    {rewardWords(draft, t)}
                </Slot>{" "}
                <Slot icon={<CalendarDays />} active={open === "when"} onClick={() => toggle("when")} testId="ob-slot-when">
                    {whenWords(draft, t)}
                </Slot>{" "}
                {conds.length === 0 && (
                    <Slot icon={delivery ? <Plus /> : <Lock />} muted active={open === "cond"} onClick={() => toggle("cond")} testId="ob-slot-add-cond">
                        {t("ob.cond.add")}
                    </Slot>
                )}
            </p>

            {open && (
                <fieldset disabled={readOnly} className="rounded-[24px] border border-[var(--card-border)] bg-[var(--card-hover,transparent)] p-5 animate-in fade-in slide-in-from-top-1" data-testid={`ob-panel-${open}`}>
                    <div className="mb-4 flex items-center justify-between">
                        <legend className="text-left text-sm font-bold" dir={dir}>
                            {t(open === "scope" ? "ob.p.scope" : open === "cond" ? "ob.p.cond" : open === "reward" ? "ob.p.reward" : "ob.p.when")}
                        </legend>
                        <button type="button" onClick={() => setOpen(null)} className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:text-foreground" aria-label={t("ob.p.done")}>
                            <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                    </div>
                    {open === "scope" && <ScopePanel draft={draft} set={set} products={products} names={names} groups={groups} />}
                    {open === "cond" &&
                        (delivery ? (
                            <CondPanel draft={draft} set={set} />
                        ) : (
                            <p className="text-left text-sm text-muted" dir={dir} data-testid="ob-cond-soon">
                                {t("ob.cond.priceSoon")}
                            </p>
                        ))}
                    {open === "reward" && <RewardPanel draft={draft} set={set} />}
                    {open === "when" && <WhenPanel draft={draft} set={set} />}
                </fieldset>
            )}
        </div>
    );
}

function ScopePanel({ draft, set, products, names, groups }: { draft: OfferDraft; set: (p: Partial<OfferDraft>) => void; products: readonly OfferProduct[]; names: ReadonlyMap<string, string>; groups: readonly ProductGroupRow[] }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [searching, setSearching] = useState(false);
    const [making, setMaking] = useState<{ name: string; ids: string[] } | null>(null);
    const [pickingForGroup, setPickingForGroup] = useState(false);
    const saveGroup = useSaveProductGroup();
    const kinds: Array<{ k: ScopeKind; icon: ReactNode }> = [
        { k: "store", icon: <Store /> },
        { k: "group", icon: <Layers /> },
        { k: "products", icon: <Package /> },
    ];
    const byId = new Map(products.map((p) => [p.id, p]));
    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-2">
                {kinds.map(({ k, icon }) => (
                    <Choice key={k} on={draft.scopeKind === k} onClick={() => set({ scopeKind: k })} icon={icon} testId={`ob-scope-${k}`}>
                        {t(`ob.p.${k}`)}
                    </Choice>
                ))}
            </div>
            {draft.scopeKind === "products" && (
                <div className="flex flex-col gap-2">
                    <div className="flex flex-wrap gap-2">
                        {draft.productIds.map((id) => (
                            <span key={id} className="inline-flex items-center gap-2 rounded-2xl border border-[var(--card-border)] py-1 pl-1 pr-2 text-sm">
                                <ProductThumb src={byId.get(id)?.image_url} size={28} />
                                <span dir="auto">{names.get(id) ?? "…"}</span>
                                <button type="button" onClick={() => set({ productIds: draft.productIds.filter((x) => x !== id) })} className="text-muted hover:text-foreground" aria-label={t("ob.p.clear")}>
                                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                            </span>
                        ))}
                        {!searching && (
                            <button type="button" onClick={() => setSearching(true)} className={cn(QUIET_BTN, "h-9 rounded-xl px-3")} data-testid="ob-add-product">
                                <Plus className="h-4 w-4" aria-hidden="true" />
                                {t("ob.p.addProduct")}
                            </button>
                        )}
                    </div>
                    {searching && (
                        <ProductSearch
                            products={products}
                            excludeIds={new Set(draft.productIds)}
                            onPickProduct={(id) => set({ productIds: [...draft.productIds, id] })}
                            onClose={() => setSearching(false)}
                        />
                    )}
                </div>
            )}
            {draft.scopeKind === "group" && (
                <div className="flex flex-col gap-3">
                    {groups.length === 0 && !making && (
                        <p className="text-left text-sm text-muted" dir={dir}>
                            {t("ob.p.noGroups")}
                        </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                        {groups.map((g) => (
                            <Choice key={g.id} on={draft.groupId === g.id} onClick={() => set({ groupId: g.id })} icon={<Layers />} testId="ob-group">
                                <span dir="auto">{g.name}</span>
                                <span className="text-xs opacity-60">{t("ob.p.groupCount", { n: g.product_ids?.length ?? 0 })}</span>
                            </Choice>
                        ))}
                        {!making && (
                            <button type="button" onClick={() => setMaking({ name: "", ids: [] })} className={cn(QUIET_BTN, "h-10 px-4")} data-testid="ob-new-group">
                                <Plus className="h-4 w-4" aria-hidden="true" />
                                {t("ob.p.newGroup")}
                            </button>
                        )}
                    </div>
                    {making && (
                        <div className="flex flex-col gap-3 rounded-2xl border border-[var(--card-border)] p-3" data-testid="ob-group-maker">
                            <input value={making.name} onChange={(e) => setMaking({ ...making, name: e.target.value })} placeholder={t("ob.p.groupName")} className={FIELD} dir="auto" data-testid="ob-group-name" />
                            <div className="flex flex-wrap gap-2">
                                {making.ids.map((id) => (
                                    <span key={id} className="inline-flex items-center gap-2 rounded-2xl border border-[var(--card-border)] py-1 pl-1 pr-2 text-sm">
                                        <ProductThumb src={byId.get(id)?.image_url} size={24} />
                                        <span dir="auto">{names.get(id) ?? "…"}</span>
                                        <button type="button" onClick={() => setMaking({ ...making, ids: making.ids.filter((x) => x !== id) })} className="text-muted hover:text-foreground" aria-label={t("ob.p.clear")}>
                                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                                        </button>
                                    </span>
                                ))}
                                {!pickingForGroup && (
                                    <button type="button" onClick={() => setPickingForGroup(true)} className={cn(QUIET_BTN, "h-9 rounded-xl px-3")}>
                                        <Plus className="h-4 w-4" aria-hidden="true" />
                                        {t("ob.p.addProduct")}
                                    </button>
                                )}
                            </div>
                            {pickingForGroup && (
                                <ProductSearch
                                    products={products}
                                    excludeIds={new Set(making.ids)}
                                    onPickProduct={(id) => setMaking({ ...making, ids: [...making.ids, id] })}
                                    onClose={() => setPickingForGroup(false)}
                                />
                            )}
                            <div className="flex gap-2">
                                <button
                                    type="button"
                                    className={PRIMARY_BTN}
                                    disabled={!making.name.trim() || making.ids.length === 0 || saveGroup.isPending}
                                    data-testid="ob-group-save"
                                    onClick={() =>
                                        saveGroup.mutate(
                                            { id: null, name: making.name, productIds: making.ids },
                                            {
                                                onSuccess: (id) => {
                                                    set({ groupId: id });
                                                    setMaking(null);
                                                    setPickingForGroup(false);
                                                    toast({ title: t("ob.p.groupSaved") });
                                                },
                                                onError: () => toast({ title: t("ob.saveFailed"), variant: "error" }),
                                            },
                                        )
                                    }
                                >
                                    {t("ob.p.groupSave")}
                                </button>
                                <button type="button" className={QUIET_BTN} onClick={() => setMaking(null)}>
                                    {t("ob.p.clear")}
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

function CondPanel({ draft, set }: { draft: OfferDraft; set: (p: Partial<OfferDraft>) => void }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const toggleGov = (code: GovernorateCode) =>
        set({ governorates: draft.governorates.includes(code) ? draft.governorates.filter((c) => c !== code) : [...draft.governorates, code] });
    return (
        <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3">
                <AmountField label={t("ob.p.subtotal")} value={draft.minSubtotalIqd} onChange={(v) => set({ minSubtotalIqd: v })} testId="ob-cond-subtotal" suffix={language === "ar" ? "د.ع" : "IQD"} />
                <AmountField label={t("ob.p.pieces")} value={draft.minPieces} onChange={(v) => set({ minPieces: v })} testId="ob-cond-pieces" />
            </div>
            <div className="flex flex-col gap-2">
                <span className="text-left text-sm text-muted" dir={dir}>
                    {t("ob.p.govs")}
                </span>
                <div className="flex flex-wrap gap-1.5">
                    {IRAQ_GOVERNORATES.map((g) => (
                        <button
                            key={g.code}
                            type="button"
                            onClick={() => toggleGov(g.code)}
                            aria-pressed={draft.governorates.includes(g.code)}
                            className={cn(
                                "h-8 rounded-xl border px-3 text-xs font-semibold",
                                draft.governorates.includes(g.code) ? "border-[var(--ink)] bg-[var(--ink)] text-white dark:border-[#EFFF00] dark:bg-[#EFFF00] dark:text-[#121212]" : "border-[var(--card-border)] text-foreground",
                            )}
                        >
                            {language === "ar" ? g.name : g.name_en}
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
}

const REWARD_KINDS: Array<{ k: RewardKind; icon: ReactNode }> = [
    { k: "free_delivery", icon: <Truck /> },
    { k: "delivery_fee", icon: <Truck /> },
    { k: "percent", icon: <Percent /> },
    { k: "amount", icon: <Tag /> },
    { k: "fixed_price", icon: <Tag /> },
];

function RewardPanel({ draft, set }: { draft: OfferDraft; set: (p: Partial<OfferDraft>) => void }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-2">
                {REWARD_KINDS.map(({ k, icon }) => (
                    <Choice
                        key={k}
                        on={draft.rewardKind === k}
                        onClick={() => set({ rewardKind: k, rewardValue: k === draft.rewardKind ? draft.rewardValue : k === "percent" ? 10 : null })}
                        icon={icon}
                        testId={`ob-reward-${k}`}
                    >
                        {t(`ob.p.kind.${k}`)}
                    </Choice>
                ))}
            </div>
            {draft.rewardKind !== "free_delivery" && (
                <div className="max-w-xs">
                    <AmountField
                        label={t(`ob.p.value.${draft.rewardKind}`)}
                        value={draft.rewardValue}
                        onChange={(v) => set({ rewardValue: v })}
                        testId="ob-reward-value"
                        suffix={draft.rewardKind === "percent" ? "%" : language === "ar" ? "د.ع" : "IQD"}
                    />
                </div>
            )}
            {!isDeliveryReward(draft.rewardKind) && (
                <p className="text-left text-xs text-muted" dir={dir}>
                    {t("ob.p.rounding")}
                </p>
            )}
        </div>
    );
}

function WhenPanel({ draft, set }: { draft: OfferDraft; set: (p: Partial<OfferDraft>) => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <div className="grid grid-cols-2 gap-3">
            {(["startsOn", "endsOn"] as const).map((key) => (
                <label key={key} className="flex flex-col gap-1.5 text-sm">
                    <span className="flex items-center justify-between">
                        <span className="text-left text-muted" dir={dir}>
                            {t(key === "startsOn" ? "ob.p.from" : "ob.p.until")}
                        </span>
                        {draft[key] && (
                            <button type="button" onClick={() => set({ [key]: null })} className="text-xs text-muted underline">
                                {t("ob.p.clear")}
                            </button>
                        )}
                    </span>
                    <input type="date" value={draft[key] ?? ""} onChange={(e) => set({ [key]: e.target.value || null })} className={FIELD} data-testid={`ob-when-${key}`} />
                </label>
            ))}
        </div>
    );
}

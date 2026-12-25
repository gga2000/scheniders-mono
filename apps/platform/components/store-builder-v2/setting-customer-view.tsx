"use client";

// =====================================================================
// SettingCustomerView — what the customer sees, beside a settings screen
// =====================================================================
// The settings screens keep their column on the left; the space beside it
// shows the shop's real checkout on a phone, with the line this setting
// changes ringed, and it follows every keystroke. The page is the
// storefront's own preview route, fed with the unsaved settings, so what it
// shows is what checkout will do, not a drawing of it.
//
// Screens that have one: points, delivery fees, discount codes
// (CUSTOMER_VIEW_PART). Pairs with apps/storefront/components/
// preview-setting-spot.tsx.
// =====================================================================

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Eye, RefreshCw } from "lucide-react";
import {
    IRAQ_GOVERNORATES,
    discountCodeKey,
    isDiscountActive,
    type DiscountCode,
    type GovernorateShippingConfig,
    type LocaleCode,
    type RuntimeContext,
    type StoreConfigV2,
} from "@scheniders/shared";
import type { UseStoreBuilderV2Return } from "@/hooks/use-store-builder-v2";
import { cn } from "@/lib/utils";
import { STRINGS, t, type EditorString } from "@/lib/editor-i18n";
import { useEditorLocale } from "@/lib/editor-locale-context";
import { buildPreviewUrl, originOf } from "@/lib/editor-shell-utils";
import type { SettingsSectionId } from "./page-tree";

export type CustomerViewPart = "points" | "delivery" | "discount";

export const CUSTOMER_VIEW_PART: Partial<Record<SettingsSectionId, CustomerViewPart>> = {
    loyalty: "points",
    shipping: "delivery",
    discounts: "discount",
};

/** Where the shop's preview is served. */
export interface StorePreviewSource {
    storefrontUrl: string;
    slug: string;
    token: string;
}

/** The phone: its page's size, and the bezel drawn round it. */
const PHONE_WIDTH = 390;
const PHONE_HEIGHT = 844;
const BEZEL = 7;
/** The page's width on screen where the column is narrow. */
const NARROW_WIDTH = 320;
/** The store has this long to answer before we say it did not open. */
const OPEN_MS = 20_000;
/** Below this window width the settings column needs all the room. */
const WIDE = "(min-width: 1280px)";
/** From this one on the phone is as big as a real one. */
const ROOMY = "(min-width: 1680px)";
/** As many choices as fit in a row of chips; more of them are a list. */
const MOST_CHIPS = 4;

function useWindowIs(query: string): boolean {
    const [is, setIs] = useState(false);
    useEffect(() => {
        if (typeof window.matchMedia !== "function") return;
        const media = window.matchMedia(query);
        const read = (): void => setIs(media.matches);
        read();
        media.addEventListener("change", read);
        return () => media.removeEventListener("change", read);
    }, [query]);
    return is;
}

type Entries = Readonly<Record<string, unknown>>;

const NOTHING: Entries = {};
const NO_RATES: NonNullable<GovernorateShippingConfig["rates"]> = {};
const NO_CODES: readonly DiscountCode[] = [];

/** The key of the entry changed last, so the phone shows the one being typed.
 *  Picking one by hand holds until another entry changes. */
function useChangedLast(entries: Entries): [string | null, (key: string) => void] {
    const [seen, setSeen] = useState(entries);
    const [key, setKey] = useState<string | null>(null);
    if (seen !== entries) {
        setSeen(entries);
        const changed = [...new Set([...Object.keys(seen), ...Object.keys(entries)])].filter(
            (k) => JSON.stringify(seen[k]) !== JSON.stringify(entries[k]),
        );
        if (changed.length === 1) setKey(changed[0]);
    }
    return [key, setKey];
}

/** The key the fee of every governorate without its own is kept under. */
const DEFAULT_FEE = "";

/** The governorates worth trying: one on the default fee, and each with a fee
 *  of its own. None while one fee is for all. */
function placesToTry(rates: GovernorateShippingConfig["rates"] = {}): string[] {
    const codes = IRAQ_GOVERNORATES.map((g) => g.code);
    const own = codes.filter((code) => rates[code]);
    return own.length === 0 ? [] : [...codes.filter((code) => !rates[code]).slice(0, 1), ...own];
}

/** Why the line is not on the page, as seen at `at`. */
function whyMissing(part: CustomerViewPart, config: StoreConfigV2, code: DiscountCode | null, at: number): EditorString | null {
    const S = STRINGS.customer_view;
    if (part === "points") return config.commerce?.loyalty?.enabled === true ? S.points_none : S.points_off;
    if (part === "delivery") return null;
    if (!code) return S.codes_none;
    return isDiscountActive(code, at) ? S.code_low : S.code_inactive;
}

interface Choice {
    id: string;
    text: string;
}

/** What the customer in the phone uses or where they live. */
function Choices({
    label,
    options,
    value,
    onPick,
}: {
    label: string;
    options: Choice[];
    value: string;
    onPick: (id: string) => void;
}): React.ReactElement {
    if (options.length > MOST_CHIPS) {
        return (
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <span className="shrink-0">{label}</span>
                <select
                    value={value}
                    data-testid="customer-view-pick"
                    onChange={(e) => onPick(e.target.value)}
                    className="h-8 min-w-0 flex-1 rounded-lg border border-(--card-border) bg-(--card-bg) px-2 text-[13px] font-semibold text-foreground focus:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                >
                    {options.map((o) => (
                        <option key={o.id} value={o.id}>
                            {o.text}
                        </option>
                    ))}
                </select>
            </label>
        );
    }
    return (
        <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-muted-foreground">{label}</span>
            {options.map((o) => (
                <button
                    key={o.id}
                    type="button"
                    aria-pressed={o.id === value}
                    data-testid={`customer-view-pick-${o.id}`}
                    onClick={() => onPick(o.id)}
                    className={cn(
                        "inline-flex h-7 max-w-36 items-center rounded-full border px-2.5 text-xs font-semibold",
                        o.id === value
                            ? "border-foreground bg-foreground text-background"
                            : "border-(--card-border) bg-(--card-bg) text-foreground hover:border-(--border-hover)",
                    )}
                >
                    <span className="truncate">{o.text}</span>
                </button>
            ))}
        </div>
    );
}

export interface SettingCustomerViewProps {
    part: CustomerViewPart;
    builder: UseStoreBuilderV2Return;
    source: StorePreviewSource;
}

export function SettingCustomerView(props: SettingCustomerViewProps): React.ReactElement | null {
    const wide = useWindowIs(WIDE);
    // Nothing loads on a window with no room for it.
    return wide ? <CustomerPhone key={props.source.storefrontUrl} {...props} /> : null;
}

/** One opening of the shop's checkout. It keeps the address it opened with: a
 *  renewed pass must not reload it, and trying again takes the newest one. */
interface Visit {
    n: number;
    url: string;
    /** The page listens. */
    ready: boolean;
    failed: boolean;
    /** Whether this setting's line is on the page, and when that was heard;
     *  null until the page has drawn the unsaved settings once. */
    line: { shown: boolean; at: number } | null;
}

const visitTo = (n: number, { storefrontUrl, slug, token }: StorePreviewSource, locale: LocaleCode): Visit => ({
    n,
    url: buildPreviewUrl(storefrontUrl, slug, "checkout", "mobile", locale, token),
    ready: false,
    failed: false,
    line: null,
});

function CustomerPhone({ part, builder, source }: SettingCustomerViewProps): React.ReactElement {
    const locale = useEditorLocale();
    const S = STRINGS.customer_view;
    const { config } = builder;
    const frame = useRef<HTMLIFrameElement>(null);
    const origin = originOf(source.storefrontUrl);
    const [visit, setVisit] = useState(() => visitTo(0, source, locale));
    const shownWidth = useWindowIs(ROOMY) ? PHONE_WIDTH : NARROW_WIDTH;
    const scale = shownWidth / PHONE_WIDTH;

    const codes = config.commerce?.discounts ?? NO_CODES;
    const defaultRate = config.commerce?.shipping?.default_rate;
    const rates = config.commerce?.shipping?.rates ?? NO_RATES;
    const entries = useMemo<Entries>(() => {
        if (part === "discount") return { ...codes };
        if (part === "delivery") return { ...rates, [DEFAULT_FEE]: defaultRate };
        return NOTHING;
    }, [part, codes, defaultRate, rates]);
    const [changedLast, pick] = useChangedLast(entries);

    const choices = useMemo<Choice[]>(() => {
        if (part === "discount") {
            return codes.flatMap((d, i) =>
                d.enabled !== false && discountCodeKey(d.code) !== "" ? [{ id: String(i), text: d.code.trim().toUpperCase() }] : [],
            );
        }
        if (part !== "delivery") return [];
        return placesToTry(rates).flatMap((code) => {
            const g = IRAQ_GOVERNORATES.find((x) => x.code === code);
            return g ? [{ id: code, text: locale === "en" ? g.name_en : locale === "ku" ? g.name_ku : g.name }] : [];
        });
    }, [part, codes, rates, locale]);
    const chosen = choices.find((c) => c.id === changedLast)?.id ?? choices[0]?.id ?? null;
    const code = part === "discount" && chosen !== null ? codes[Number(chosen)] : null;
    const place = part === "delivery" ? chosen : null;

    useEffect(() => {
        const timer = setTimeout(() => setVisit((v) => ({ ...v, failed: true })), OPEN_MS);
        const onMessage = (e: MessageEvent): void => {
            if (e.origin !== origin || e.source !== frame.current?.contentWindow) return;
            const data = e.data as { source?: string; type?: string; shown?: boolean } | null;
            if (data?.source !== "schn-preview") return;
            if (data.type === "ready") setVisit((v) => ({ ...v, ready: true }));
            if (data.type === "part_shown") {
                clearTimeout(timer);
                const line = { shown: data.shown === true, at: Date.now() };
                setVisit((v) => ({ ...v, failed: false, line }));
            }
        };
        window.addEventListener("message", onMessage);
        return () => {
            clearTimeout(timer);
            window.removeEventListener("message", onMessage);
        };
    }, [origin, visit.n]);

    const post = useCallback(
        (msg: Record<string, unknown>): void => {
            frame.current?.contentWindow?.postMessage({ source: "schn-editor", ...msg }, origin);
        },
        [origin],
    );

    // The unsaved shop, a moment after the last keystroke.
    useEffect(() => {
        if (!visit.ready) return;
        const timer = setTimeout(() => {
            const page = config.pages.find((p) => p.page_id === "checkout");
            const runtime: RuntimeContext = {
                page_id: "checkout",
                breakpoint: "mobile",
                locale,
                audience_segments: [],
                ab_test_arms: {},
                now: new Date(),
            };
            post({ type: "brand_kit_update", payload: config.brand_kit });
            post({ type: "globals_update", payload: config.globals });
            if (page) post({ type: "page_config_update", payload: page });
            post({ type: "runtime_update", payload: runtime });
            post({ type: "commerce_update", payload: config.commerce ?? {} });
            post({ type: "setting_spot", part, coupon: code, governorate: place });
        }, 120);
        return () => clearTimeout(timer);
    }, [visit.n, visit.ready, config, locale, part, code, place, post]);

    const missing = visit.line?.shown === false ? whyMissing(part, config, code, visit.line.at) : null;

    return (
        <aside
            data-testid="customer-view"
            data-part={part}
            aria-label={t(S.heading, locale)}
            className="flex min-h-0 min-w-0 shrink-0 grow basis-[392px] justify-center border-l border-(--card-border) bg-(--background-soft) px-5 pb-5 pt-3"
        >
            <div className="flex min-h-0 w-full max-w-[420px] flex-col gap-3">
                <div className="flex items-center gap-2.5">
                    <span aria-hidden="true" className="sb-tile sb-tile--conversion flex h-8 w-8 shrink-0">
                        <Eye className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 [&_*]:text-left!">
                        <h3 className="text-sm font-semibold text-foreground">{t(S.heading, locale)}</h3>
                        <p className="text-[11px] text-muted-foreground">{t(S.live, locale)}</p>
                    </div>
                </div>

                {chosen !== null && choices.length > 1 ? (
                    <Choices
                        label={t(part === "discount" ? S.pick_code : S.pick_place, locale)}
                        options={choices}
                        value={chosen}
                        onPick={pick}
                    />
                ) : null}
                {missing ? (
                    <p
                        role="status"
                        data-testid="customer-view-missing"
                        className="rounded-lg bg-amber-100 px-3 py-2 text-left! text-xs font-medium text-amber-900 dark:bg-amber-400/15 dark:text-amber-200"
                    >
                        {t(missing, locale)}
                    </p>
                ) : null}

                <div
                    className="relative mx-auto min-h-0 flex-1 overflow-hidden rounded-[34px] border-[#33241f] bg-white shadow-(--card-shadow-hover)"
                    style={{
                        width: shownWidth + 2 * BEZEL,
                        maxHeight: Math.round(PHONE_HEIGHT * scale) + 2 * BEZEL,
                        borderWidth: BEZEL,
                    }}
                >
                    <iframe
                        key={visit.n}
                        ref={frame}
                        src={visit.url}
                        title={t(S.heading, locale)}
                        data-testid="customer-view-frame"
                        className="border-0 bg-white"
                        style={{
                            width: PHONE_WIDTH,
                            height: `${100 / scale}%`,
                            transform: `scale(${scale})`,
                            transformOrigin: "top left",
                        }}
                    />
                    {/* Until the unsaved settings are on the page: before that
                        it shows the saved ones, at the top of the page. */}
                    {visit.line === null ? (
                        <div
                            data-testid="customer-view-cover"
                            className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-white p-6 text-center text-sm text-neutral-600"
                        >
                            <span role="status">{t(visit.failed ? S.failed : S.loading, locale)}</span>
                            {visit.failed ? (
                                <button
                                    type="button"
                                    onClick={() => setVisit((v) => visitTo(v.n + 1, source, locale))}
                                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-300 px-3 text-xs font-semibold text-neutral-800 hover:bg-neutral-100"
                                >
                                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                                    {t(S.retry, locale)}
                                </button>
                            ) : null}
                        </div>
                    ) : null}
                </div>
            </div>
        </aside>
    );
}

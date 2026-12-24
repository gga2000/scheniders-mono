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
    type DiscountCode,
    type LocaleCode,
    type RuntimeContext,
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

const PHONE_WIDTH = 390;
const FRAME_WIDTH = 320;
const SCALE = FRAME_WIDTH / PHONE_WIDTH;
/** The store has this long to answer before we say it did not open. */
const OPEN_MS = 20_000;
/** Below this window width the settings column needs all the room. */
const WIDE = "(min-width: 1280px)";

function useWide(): boolean {
    const [wide, setWide] = useState(false);
    useEffect(() => {
        if (typeof window.matchMedia !== "function") return;
        const media = window.matchMedia(WIDE);
        const read = (): void => setWide(media.matches);
        read();
        media.addEventListener("change", read);
        return () => media.removeEventListener("change", read);
    }, []);
    return wide;
}

/** The governorates worth trying: Baghdad and those with a fee of their own. */
function placesToTry(config: UseStoreBuilderV2Return["config"]): string[] {
    const own = Object.entries(config.commerce?.shipping?.rates ?? {}).flatMap(([code, rate]) =>
        rate && code !== "BG" ? [code] : [],
    );
    return own.length > 0 ? ["BG", ...own.slice(0, 3)] : [];
}

function whyMissing(part: CustomerViewPart, config: UseStoreBuilderV2Return["config"], code: DiscountCode | null): EditorString | null {
    const S = STRINGS.customer_view;
    if (part === "points") return config.commerce?.loyalty?.enabled === true ? S.points_none : S.points_off;
    if (part === "discount") return code ? S.code_low : S.codes_none;
    return null;
}

function Chips({
    label,
    options,
    value,
    onPick,
}: {
    label: string;
    options: { id: string; text: string }[];
    value: string;
    onPick: (id: string) => void;
}): React.ReactElement {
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
    const wide = useWide();
    // Nothing loads on a window with no room for it.
    return wide ? <CustomerPhone {...props} /> : null;
}

function CustomerPhone({ part, builder, source }: SettingCustomerViewProps): React.ReactElement {
    const locale = useEditorLocale();
    const S = STRINGS.customer_view;
    const { config } = builder;
    const frame = useRef<HTMLIFrameElement>(null);
    const origin = originOf(source.storefrontUrl);
    const [visit, setVisit] = useState(0);
    const [ready, setReady] = useState(false);
    const [failed, setFailed] = useState(false);
    const [shown, setShown] = useState<boolean | null>(null);

    // The page opens once; language and settings reach it as messages.
    const firstLocale = useRef<LocaleCode>(locale);
    const url = useMemo(
        () => buildPreviewUrl(source.storefrontUrl, source.slug, "checkout", "mobile", firstLocale.current, source.token),
        [source.storefrontUrl, source.slug, source.token],
    );

    const codes = useMemo(
        () => (config.commerce?.discounts ?? []).filter((d) => d.enabled !== false && discountCodeKey(d.code) !== ""),
        [config.commerce?.discounts],
    );
    const [pickedCode, setPickedCode] = useState<string | null>(null);
    const code = part === "discount" ? (codes.find((d) => discountCodeKey(d.code) === pickedCode) ?? codes[0] ?? null) : null;

    const places = useMemo(() => (part === "delivery" ? placesToTry(config) : []), [part, config]);
    const [pickedPlace, setPickedPlace] = useState<string | null>(null);
    const place = places.length > 0 ? (pickedPlace && places.includes(pickedPlace) ? pickedPlace : places[0]) : null;

    useEffect(() => {
        setReady(false);
        setFailed(false);
        setShown(null);
        const timer = setTimeout(() => setFailed(true), OPEN_MS);
        const onMessage = (e: MessageEvent): void => {
            if (e.origin !== origin || e.source !== frame.current?.contentWindow) return;
            const data = e.data as { source?: string; type?: string; shown?: boolean } | null;
            if (data?.source !== "schn-preview") return;
            if (data.type === "ready") {
                clearTimeout(timer);
                setFailed(false);
                setReady(true);
            }
            if (data.type === "part_shown") setShown(data.shown === true);
        };
        window.addEventListener("message", onMessage);
        return () => {
            clearTimeout(timer);
            window.removeEventListener("message", onMessage);
        };
    }, [origin, url, visit]);

    const post = useCallback(
        (msg: Record<string, unknown>): void => {
            frame.current?.contentWindow?.postMessage({ source: "schn-editor", ...msg }, origin);
        },
        [origin],
    );

    // The unsaved shop, a moment after the last keystroke.
    useEffect(() => {
        if (!ready) return;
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
    }, [ready, config, locale, part, code, place, post]);

    const missing = shown === false ? whyMissing(part, config, code) : null;
    const placeName = (id: string): string => {
        const g = IRAQ_GOVERNORATES.find((x) => x.code === id);
        if (!g) return id;
        return locale === "en" ? g.name_en : locale === "ku" ? g.name_ku : g.name;
    };

    return (
        <aside
            data-testid="customer-view"
            data-part={part}
            aria-label={t(S.heading, locale)}
            className="flex w-[392px] shrink-0 flex-col gap-3 border-l border-(--card-border) bg-(--background-soft) px-5 pb-5 pt-3"
        >
            <div className="flex items-center gap-2.5">
                <span aria-hidden="true" className="sb-tile sb-tile--conversion flex h-8 w-8 shrink-0">
                    <Eye className="h-4 w-4" />
                </span>
                <div className="min-w-0 [&_*]:text-left!">
                    <h3 className="text-sm font-semibold text-foreground">{t(S.heading, locale)}</h3>
                    <p className="text-[11px] text-muted-foreground">{t(S.live, locale)}</p>
                </div>
            </div>

            {codes.length > 1 && part === "discount" && code ? (
                <Chips
                    label={t(S.pick_code, locale)}
                    options={codes.slice(0, 5).map((d) => ({ id: discountCodeKey(d.code), text: d.code.trim().toUpperCase() }))}
                    value={discountCodeKey(code.code)}
                    onPick={setPickedCode}
                />
            ) : null}
            {place ? (
                <Chips
                    label={t(S.pick_place, locale)}
                    options={places.map((id) => ({ id, text: placeName(id) }))}
                    value={place}
                    onPick={setPickedPlace}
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
                className="relative mx-auto min-h-0 w-[334px] flex-1 overflow-hidden rounded-[34px] border-[7px] border-[#33241f] bg-white shadow-(--card-shadow-hover)"
            >
                <iframe
                    key={visit}
                    ref={frame}
                    src={url}
                    title={t(S.heading, locale)}
                    data-testid="customer-view-frame"
                    className={cn("border-0 bg-white", !ready && "invisible")}
                    style={{
                        width: PHONE_WIDTH,
                        height: `${100 / SCALE}%`,
                        transform: `scale(${SCALE})`,
                        transformOrigin: "top left",
                    }}
                />
                {!ready ? (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-sm text-neutral-600">
                        <span role="status">{t(failed ? S.failed : S.loading, locale)}</span>
                        {failed ? (
                            <button
                                type="button"
                                onClick={() => setVisit((n) => n + 1)}
                                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-300 px-3 text-xs font-semibold text-neutral-800 hover:bg-neutral-100"
                            >
                                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                                {t(S.retry, locale)}
                            </button>
                        ) : null}
                    </div>
                ) : null}
            </div>
        </aside>
    );
}

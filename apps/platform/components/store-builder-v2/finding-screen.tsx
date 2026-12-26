"use client";

// =====================================================================
// FindingScreen — the parts that help a shopper find, ask and order
// =====================================================================
// Edits config.commerce.finding. The store reads it through
// `findingSettings`, and so does this screen, so a switch never shows
// anything but what the store does.
// =====================================================================

import { useCallback } from "react";
import { Switch } from "@scheniders/ui/switch";
import { MAX_PINNED_AD_PRODUCTS, findingSettings, type StoreFindingConfig } from "@scheniders/shared";
import type { UseStoreBuilderV2Return } from "@/hooks/use-store-builder-v2";
import { STRINGS, t as tx, tFormat } from "@/lib/editor-i18n";
import { useEditorLocale } from "@/lib/editor-locale-context";
import { ProductPickerField } from "./resource-picker";
import { ScreenHeader, settingSwitchCls } from "./screen-header";

export interface FindingScreenProps {
    builder: UseStoreBuilderV2Return;
    onClose: () => void;
}

const S = STRINGS.finding;

export function FindingScreen({ builder, onClose }: FindingScreenProps): React.ReactElement {
    const locale = useEditorLocale();
    const settings = findingSettings(builder.config.commerce);

    const update = useCallback(
        (patch: StoreFindingConfig): void => {
            builder.setConfig(
                (prev) => ({
                    ...prev,
                    commerce: { ...prev.commerce, finding: { ...prev.commerce?.finding, ...patch } },
                }),
                tFormat(STRINGS.history.edit_named, locale, { name: tx(STRINGS.page_tree.setting_finding, locale) }),
            );
        },
        [builder, locale],
    );

    const rows = [
        { key: "ads_shelf", on: settings.adsShelf, title: S.ads, hint: S.ads_hint },
        { key: "seen_lately", on: settings.seenLately, title: S.seen, hint: S.seen_hint },
        { key: "more_products", on: settings.moreProducts, title: S.more, hint: S.more_hint },
        { key: "wishes", on: settings.wishes, title: S.wishes, hint: S.wishes_hint },
        { key: "questions", on: settings.questions, title: S.questions, hint: S.questions_hint },
        { key: "group_basket", on: settings.groupBasket, title: S.group, hint: S.group_hint },
        { key: "reorder", on: settings.reorder, title: S.reorder, hint: S.reorder_hint },
    ] as const;

    return (
        <div data-testid="finding-screen" className="flex h-full w-full flex-col bg-background">
            <ScreenHeader setting="finding" subtitle={tx(S.intro, locale)} onBack={onClose} backTestId="finding-close" />
            <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-5 *:max-w-3xl">
                {rows.map((row) => (
                    <div key={row.key} className="rounded-xl border border-(--card-border) bg-(--card-bg) p-3">
                        <label className="flex items-center justify-between gap-3">
                            <span className="min-w-0">
                                <span className="block text-left! text-sm font-medium text-foreground">{tx(row.title, locale)}</span>
                                <span className="mt-0.5 block text-left! text-xs text-muted-foreground">{tx(row.hint, locale)}</span>
                            </span>
                            <Switch
                                className={settingSwitchCls}
                                data-testid={`finding-${row.key}`}
                                checked={row.on}
                                onCheckedChange={(on) => update({ [row.key]: on })}
                            />
                        </label>
                        {row.key === "ads_shelf" && row.on && (
                            <div className="mt-3 border-t border-(--card-border) pt-3">
                                <ProductPickerField
                                    label={tx(S.ads_pick, locale)}
                                    value={settings.pinnedAdProducts}
                                    onChange={(next) =>
                                        update({ ads_products: Array.isArray(next) ? next.slice(0, MAX_PINNED_AD_PRODUCTS) : [] })
                                    }
                                    multiple
                                    locale={locale}
                                    testId="finding-ads-products"
                                />
                                <p className="mt-1 text-left! text-xs text-muted-foreground">
                                    {tFormat(S.ads_pick_hint, locale, { max: String(MAX_PINNED_AD_PRODUCTS) })}
                                </p>
                            </div>
                        )}
                    </div>
                ))}
            </div>
        </div>
    );
}

"use client";

import { useQuery } from "@tanstack/react-query";
import { usePrimeConnection } from "@/hooks/use-prime-link";
import { readSetting, useSettings, type SettingValue } from "@/hooks/use-settings";
import { useStoreSnapshot } from "@/hooks/use-settings-attention";
import { LABEL_MAX_WARNINGS, LABEL_RULE_KINDS, LABEL_RULES, LABEL_TEXT_LIMITS, LABEL_WARNING_KEYS, type LabelRuleKind, type LabelWarningKey } from "@/lib/dispatch-label";
import { loadLabelLogo } from "@/lib/label-logo";
import type { LabelBrand } from "@/lib/shipping-labels";

/** The tape warnings saved, known keys only, at most three; before they could be picked, the fragile switch meant glass. */
export function labelWarningsFromSettings(print: SettingValue<"print_settings">): LabelWarningKey[] {
    if (!Array.isArray(print.label_warnings)) return print.fragile_warning === true ? ["glass"] : [];
    const known = print.label_warnings.filter((k): k is LabelWarningKey => (LABEL_WARNING_KEYS as string[]).includes(k));
    return [...new Set(known)].slice(0, LABEL_MAX_WARNINGS);
}

/** The rule the box prints; anything unknown reads as "do not open", the only rule there was before. */
export function labelRuleKind(print: SettingValue<"print_settings">): LabelRuleKind {
    return (LABEL_RULE_KINDS as string[]).includes(print.no_open_kind ?? "") ? (print.no_open_kind as LabelRuleKind) : "noopen";
}

/**
 * What the label carries for these print settings: the Prime mark when the shop's
 * parcels go through the Prime API, its line (name, support number, logo), the
 * warnings on its tape, its rule box in its words (or the rule's own words), and
 * its note to customers. Saved text longer than Settings allows is cut.
 */
export function labelBrandFromSettings(
    print: SettingValue<"print_settings">,
    { primeLinked, shopLogo, store }: { primeLinked: boolean; shopLogo: string | null; store: { name: string; whatsappNumber: string } | null },
): LabelBrand {
    const text = (value: string | undefined, limit: number) => (value ?? "").trim().slice(0, limit);
    const kind = labelRuleKind(print);
    const preset = LABEL_RULES[kind];
    const phone = print.shop_phone === false ? "" : text(print.shop_phone_number, 20) || (store?.whatsappNumber ?? "");
    return {
        primeLogo: primeLinked,
        shopLogo: print.shop_logo === true ? shopLogo : null,
        shop: print.shop_line !== false && store?.name.trim() ? { name: store.name.trim(), phone } : null,
        warnings: labelWarningsFromSettings(print),
        ownWarning: text(print.own_warning, LABEL_TEXT_LIMITS.ownWarning),
        rule:
            print.no_open_warning === true
                ? {
                      kind,
                      text: text(print.no_open_text, LABEL_TEXT_LIMITS.noOpenText) || preset.text,
                      // Unset = the rule's own second line; a shop that cleared it gets none.
                      subtext: print.no_open_subtext === undefined ? preset.subtext : text(print.no_open_subtext, LABEL_TEXT_LIMITS.noOpenSubtext),
                  }
                : null,
        customerNote: text(print.customer_note, LABEL_TEXT_LIMITS.customerNote),
        // On unless the shop turned it off: an order of three pieces or more is where a piece gets left behind.
        packingSlip: print.packing_slip !== false,
    };
}

/** The shop logo as a label-ready data URL; null while loading, when there is none, or when it could not be read. */
export function useLabelLogo(url: string | null) {
    return useQuery({
        queryKey: ["label-logo", url],
        enabled: Boolean(url),
        staleTime: Infinity,
        retry: 1,
        queryFn: () => loadLabelLogo(url as string),
    });
}

/** This shop's label marks, as its print settings say. */
export function useLabelBrand(): LabelBrand {
    const prime = usePrimeConnection();
    const { settings } = useSettings();
    const print = readSetting(settings, "print_settings");
    const wantsLogo = print.shop_logo === true;
    const store = useStoreSnapshot();
    const logo = useLabelLogo(wantsLogo ? (store.data?.logoUrl ?? null) : null);
    return labelBrandFromSettings(print, { primeLinked: prime.connected, shopLogo: logo.data ?? null, store: store.data ?? null });
}

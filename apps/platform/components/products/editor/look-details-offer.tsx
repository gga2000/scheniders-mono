"use client";

import { Plus } from "lucide-react";
import type { ProductAttributeDef } from "@scheniders/shared";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useAddAttributeTemplateMutation } from "@/hooks/use-product-attributes-query";
import { toast } from "@/hooks/use-toast";
import type { PackAttribute } from "@/lib/store-templates/content-packs";
import { LOOK_DETAILS } from "@/lib/store-templates/t2/details";
import { attributeLabel } from "./product-attributes-section";

/**
 * The details the store's look has a place for and the shop's list lacks, one tap each. A shop that starts on a look
 * gets them with it; one that changed to it later got the look alone, and a car parts shop had nowhere to write which
 * cars a part fits. A tap adds the detail to the shop's list, so its field shows above, on every product.
 */
export function LookDetailsOffer({ looks, defs }: { looks: readonly string[]; defs: readonly ProductAttributeDef[] }) {
    const { t, language } = useLanguage();
    const textDir = useTextDir();
    const add = useAddAttributeTemplateMutation();

    const have = new Set(defs.map((d) => d.key));
    const missing = new Map(looks.flatMap((look) => LOOK_DETAILS[look] ?? []).flatMap((d) => (have.has(d.key) ? [] : [[d.key, d]])));
    if (missing.size === 0) return null;

    const take = (detail: PackAttribute) =>
        add.mutate(
            { attributes: [detail], after: defs.reduce((max, d) => Math.max(max, d.display_order), 0) },
            { onError: () => toast.error(t("attributes.look.failed")) },
        );

    return (
        <div className="mt-5 space-y-2">
            <p dir={textDir} className="text-left text-[13px] text-muted">
                {t("attributes.look.offer")}
            </p>
            <div className="flex flex-wrap gap-2">
                {[...missing.values()].map((detail) => (
                    <button
                        key={detail.key}
                        type="button"
                        disabled={add.isPending}
                        onClick={() => take(detail)}
                        className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--background)] px-3.5 text-[14px] font-medium text-foreground transition-colors hover:bg-[var(--card-border)]/45 disabled:opacity-50"
                    >
                        <Plus aria-hidden className="h-4 w-4" />
                        <span dir={textDir}>{attributeLabel(detail.name_i18n, language, detail.key)}</span>
                    </button>
                ))}
            </div>
        </div>
    );
}

"use client";

import Link from "next/link";
import { Paintbrush } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";

/**
 * From a product to the look of its page: the store editor opens on the product page and draws it with
 * this product. With unsaved changes it opens beside the page, so nothing typed is lost.
 */
export function StorePageLink({ productId, unsaved }: { productId: string; unsaved: boolean }) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    return (
        <Link
            href={`/store/edit?page=product&product=${encodeURIComponent(productId)}`}
            target={unsaved ? "_blank" : undefined}
            dir={textDir}
            className="inline-flex min-h-6 shrink-0 items-center gap-1.5 text-[13px] font-semibold text-foreground underline-offset-4 hover:underline"
        >
            <Paintbrush aria-hidden className="h-3.5 w-3.5" />
            {t("productEditor.parts.arrange")}
        </Link>
    );
}

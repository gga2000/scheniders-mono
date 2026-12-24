import { ThumbImg } from "@scheniders/ui/thumb-img";
import type { ReactNode } from "react";
import { ImagePlus, ShoppingBag } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * A small picture of the top of the merchant's shop: logo, name and the
 * cart. The guide draws it on the shop step while the merchant types, and
 * on the last step to show what opens. Anything under the bar (the first
 * product) goes in `children`.
 */
export function GuideShopBar({
    logo,
    name,
    nameMuted = false,
    children,
}: {
    logo: string;
    name: string;
    /** The name is a placeholder: nothing is typed yet. */
    nameMuted?: boolean;
    children?: ReactNode;
}) {
    return (
        <div className="grid gap-2 rounded-xl bg-white px-3 py-2 text-neutral-900" data-testid="merchant-guide-shop-bar">
            <div className="flex items-center gap-2.5" aria-hidden="true">
                <span className="grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-lg bg-neutral-100">
                    {logo ? (
                        <ThumbImg size={28} src={logo} alt="" className="h-full w-full object-contain" />
                    ) : (
                        <ImagePlus className="h-3.5 w-3.5 text-neutral-400" />
                    )}
                </span>
                <span dir="auto" className={cn("min-w-0 flex-1 truncate text-left text-sm font-bold", nameMuted && "text-neutral-400")}>
                    {name}
                </span>
                <ShoppingBag className="h-4 w-4 shrink-0" />
            </div>
            {children}
        </div>
    );
}

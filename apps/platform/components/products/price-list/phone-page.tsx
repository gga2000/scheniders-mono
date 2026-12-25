import type { ComponentProps } from "react";
import { Glyph, PriceListPhone, type PriceListSheet } from "@scheniders/sections/price-list";
import { isOptimizableImage } from "@scheniders/ui/optimizable-image";

type Props = ComponentProps<typeof PriceListPhone>;

const plainLink: Props["link"] = (_, className, children) => <span className={className}>{children}</span>;

const plus: Props["add"] = (entry) =>
    entry.soldOut ? null : (
        <span className="pl-step">
            <span className="pl-pick">
                <Glyph size={20} width={2.4}>
                    <path d="M12 5v14M5 12h14" />
                </Glyph>
            </span>
        </span>
    );

const notOptimized = (src: string) => !isOptimizableImage(src);

/** The customer's page itself, with nothing on it to press. */
export function PhonePage(sheet: PriceListSheet) {
    return <PriceListPhone {...sheet} link={plainLink} add={plus} bar={null} unoptimized={notOptimized} />;
}

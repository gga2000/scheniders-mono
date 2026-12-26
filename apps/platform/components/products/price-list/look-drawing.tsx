import type { PriceListLook } from "@scheniders/shared";
import type { PriceListSheet } from "@scheniders/sections/price-list";
import { PRICE_LIST_FONTS } from "@scheniders/sections/price-list/fonts";
import { PhonePage } from "./phone-page";
import { Scaled } from "./scaled";

const PHONE_WIDTH = 390;
/** All a small drawing has room for. */
const SHOWN = 4;

interface LookDrawingProps {
    sheet: PriceListSheet;
    look: PriceListLook;
    width: number;
    height: number;
}

/** The top of the customer's page in one look, small. Drawn when it comes into view. */
export function LookDrawing({ sheet, look, width, height }: LookDrawingProps) {
    const scale = width / PHONE_WIDTH;
    return (
        <span aria-hidden inert className="block [content-visibility:auto]" style={{ width, height }}>
            <Scaled width={PHONE_WIDTH} height={height / scale} scale={scale}>
                <PhonePage {...sheet} look={look} fontClass={PRICE_LIST_FONTS[look]} entries={sheet.entries.slice(0, SHOWN)} />
            </Scaled>
        </span>
    );
}

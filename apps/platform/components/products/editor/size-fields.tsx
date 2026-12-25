"use client";

import { useState } from "react";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import type { WrittenSize } from "@scheniders/shared";
import { formSize, type ProductEditorFormData } from "@/hooks/use-product-editor";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { fieldLabel } from "./editor-card";
import { NumberBox } from "./number-box";

type Side = "height" | "width" | "depth";
/** In the order they sit around the piece: its left edge, its front, its side. */
const SIDES: readonly Side[] = ["height", "width", "depth"];

/** The longest a piece is drawn, px, and how much of its depth shows from the front. */
const DRAWN = 148;
const LEAN = 0.32;
const MAX_CM = 2000;

/** The piece as a box in its typed proportions, its photo on the front: a side typed in the wrong place shows at once. */
function PieceDrawing({ size, photo, active }: { size: WrittenSize; photo?: string; active: Side | null }) {
    const known = size.width_cm !== null && size.height_cm !== null;
    // Before any number, a plain cube shows what the three sides are; a depth not typed yet draws the piece flat.
    const width = size.width_cm ?? size.height_cm ?? 1;
    const height = size.height_cm ?? width;
    const lean = (size.depth_cm ?? (known ? 0 : Math.min(width, height))) * LEAN;
    const scale = DRAWN / Math.max(width + lean, height + lean);
    const [w, h, d] = [width, height, lean].map((n) => Math.max(4, Math.round(n * scale)));
    const moves = "absolute transition-all duration-300 ease-out motion-reduce:transition-none";
    const edge = (side: Side) => cn(moves, "rounded-full bg-foreground", active === side ? "opacity-100" : "opacity-0");
    return (
        <div aria-hidden data-size-drawing className="grid place-items-center" style={{ height: DRAWN + 8 }}>
            <div className={cn("relative transition-all duration-300 ease-out motion-reduce:transition-none", !known && "opacity-55")} style={{ width: w + d, height: h + d }}>
                <span className={cn(moves, "overflow-hidden bg-[var(--background)]")} style={{ left: 0, bottom: 0, width: w, height: h }}>
                    {photo && <ThumbImg src={photo} size={DRAWN} alt="" className="h-full w-full object-cover" />}
                </span>
                <span className={cn(moves, "origin-bottom -skew-x-45 bg-[var(--card-border)]/55")} style={{ left: 0, bottom: h, width: w, height: d }} />
                <span className={cn(moves, "origin-left -skew-y-45 bg-[var(--card-border)]")} style={{ left: w, bottom: 0, width: d, height: h }} />
                <span className={edge("height")} style={{ left: -5, bottom: 0, width: 3, height: h }} />
                <span className={edge("width")} style={{ left: 0, bottom: -5, width: w, height: 3 }} />
                <span className={cn(edge("depth"), "origin-left -skew-y-45")} style={{ left: w + 2, bottom: -5, width: d, height: 3 }} />
            </div>
        </div>
    );
}

interface SizeFieldsProps {
    formData: ProductEditorFormData;
    updateField: <K extends keyof ProductEditorFormData>(field: K, value: ProductEditorFormData[K]) => void;
    /** The shop's look draws its products to scale: say what the numbers are for. */
    drawn?: boolean;
}

/** The piece's own size, typed around a drawing of it. */
export function SizeFields({ formData, updateField, drawn = false }: SizeFieldsProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const [active, setActive] = useState<Side | null>(null);
    const size = formSize(formData);
    const needsWidth = size.width_cm === null && (size.height_cm !== null || size.depth_cm !== null);
    return (
        <div className="@container space-y-3" data-size-fields>
            <div className="grid grid-cols-3 items-center gap-x-3 gap-y-3 @min-[460px]:grid-cols-[8rem_minmax(0,1fr)_8rem]">
                <div className="col-span-3 @min-[460px]:col-span-1 @min-[460px]:col-start-2 @min-[460px]:row-start-1">
                    <PieceDrawing size={size} photo={formData.image_url || undefined} active={active} />
                </div>
                {SIDES.map((side) => (
                    <div
                        key={side}
                        className={cn(
                            side === "height" && "@min-[460px]:col-start-1 @min-[460px]:row-start-1",
                            side === "width" && "@min-[460px]:col-start-2 @min-[460px]:row-start-2 @min-[460px]:mx-auto @min-[460px]:w-32",
                            side === "depth" && "@min-[460px]:col-start-3 @min-[460px]:row-start-1",
                        )}
                    >
                        <label htmlFor={`product-${side}`} className={fieldLabel}>
                            {t(`productEditor.size.${side}`)}
                        </label>
                        <NumberBox
                            id={`product-${side}`}
                            label={t(`productEditor.size.${side}`)}
                            value={formData[`dimensions_${side}`]}
                            onChange={(n) => updateField(`dimensions_${side}`, n)}
                            min={0.1}
                            max={MAX_CM}
                            unit={t("productEditor.size.cm")}
                            onFocus={() => setActive(side)}
                            onBlur={() => setActive(null)}
                        />
                    </div>
                ))}
            </div>
            <p dir={textDir} role="status" className={cn("text-left text-xs", needsWidth ? "font-medium text-foreground" : "text-muted")}>
                {t(needsWidth ? "productEditor.size.needsWidth" : drawn ? "productEditor.size.drawn" : "productEditor.size.hint")}
            </p>
        </div>
    );
}

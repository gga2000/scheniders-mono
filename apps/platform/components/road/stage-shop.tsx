import { NUMBER_FACE } from "@/components/goals/number-face";
import { signSize, signWords } from "@/lib/goals/stage-signs";
import { StageDrawing } from "./stage-drawing";

/** The shop of a stage with the merchant's own name on its sign, inside an svg (stage-drawing.tsx says where it stands). */
export function StageShopArt({ stage, name }: { stage: number; name: string }) {
    const words = signWords(name);
    const { x, y, ink, size } = signSize(stage, words);
    return (
        <>
            <StageDrawing stage={stage} />
            <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fill={ink} fontSize={size} className={NUMBER_FACE} style={{ fontWeight: 700, unicodeBidi: "plaintext" }}>
                {words}
            </text>
        </>
    );
}

/** The same shop as a picture of its own. */
export function StageShop({ stage, name, className }: { stage: number; name: string; className?: string }) {
    return (
        <svg viewBox="-10 -34 280 314" aria-hidden="true" className={className} style={{ overflow: "visible" }}>
            <StageShopArt stage={stage} name={name} />
        </svg>
    );
}

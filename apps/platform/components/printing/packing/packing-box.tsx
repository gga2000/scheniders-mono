"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Package } from "lucide-react";
import { DeskParcel } from "@scheniders/sections/helpers/desk-parcel";
import { isStill } from "@/components/orders/flight/card-on-page";
import { ProductThumb } from "@/components/products/product-thumb";
import type { OpenParcel } from "@/hooks/use-packing-station";
import { atRest, MOST_PIECES, PIECE, sendToList, standing, throwIn } from "./box-motion";
import { FIRST_BOX, newBox, nextBox } from "./box-state";

interface PackingBoxProps {
    parcel: OpenParcel | null;
    /** The order that was just saved as packed. */
    packedId: string | null;
}

/**
 * The parcel being packed, as a box beside the station: every confirmed photo
 * goes in, and it shuts, taped and labelled, when the parcel is saved. A
 * missing piece is an open box. A picture only: nothing waits for it, and the
 * next label starts the next box at once.
 */
export function PackingBox({ parcel, packedId }: PackingBoxProps) {
    const [box, setBox] = useState(() => nextBox(FIRST_BOX, parcel, null));
    const next = nextBox(box, parcel, packedId);
    if (next !== box) setBox(next);

    const stage = useRef<HTMLDivElement>(null);
    const drawn = useRef(box.pieces);
    useLayoutEffect(() => {
        const came = box.pieces.filter((piece) => !drawn.current.includes(piece));
        drawn.current = box.pieces;
        if (stage.current && came.length > 0 && !isStill()) throwIn(stage.current, came);
    }, [box.pieces]);

    // The last piece may still be in the air when the parcel is saved.
    useEffect(() => {
        if (box.state !== "saved" || !stage.current) return;
        let live = true;
        const shut = () => live && setBox({ ...box, state: "shut" });
        if (isStill()) shut();
        else void atRest(stage.current).then(shut);
        return () => {
            live = false;
        };
    }, [box]);

    useLayoutEffect(() => {
        if (box.state !== "shut" || !box.orderId || !stage.current || isStill()) return;
        return sendToList(stage.current, box.orderId, () => setBox(newBox));
    }, [box]);

    const shut = box.state === "shut";
    // Above it a long list fades out, clear of the open flaps.
    return (
        <div className="relative hidden h-[228px] shrink-0 pt-3.5 before:pointer-events-none before:absolute before:inset-x-0 before:-top-10 before:h-[42px] before:bg-gradient-to-t before:from-[var(--background)] before:from-10% before:to-transparent md:block">
            <div ref={stage}>
                <DeskParcel key={box.round} orderNumber={box.orderNumber} shut={shut}>
                    {box.pieces.slice(-MOST_PIECES).map((piece) => (
                        <div
                            key={piece.n}
                            data-piece={piece.n}
                            className="overflow-hidden rounded-[20px] bg-[var(--card-bg)] text-muted shadow-[0_0_0_2px_rgb(60_38_14/.25),0_5px_14px_rgb(60_38_14/.35)]"
                            style={{ width: PIECE, height: PIECE, left: -PIECE / 2, top: -PIECE / 2, transform: standing(piece, shut) }}
                        >
                            {piece.imageUrl ? <ProductThumb src={piece.imageUrl} alt="" sizes="260px" /> : <Package className="absolute inset-0 m-auto h-20 w-20" />}
                        </div>
                    ))}
                </DeskParcel>
            </div>
        </div>
    );
}

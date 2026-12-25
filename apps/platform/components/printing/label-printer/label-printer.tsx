"use client";

import { useMemo, type Ref, type RefObject } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { LabelsFile } from "@/hooks/use-dispatch-run";
import { orderBoxes } from "@/lib/shipping-labels";
import type { Order } from "@/lib/supabase";
import { MOTION } from "@scheniders/ui/motion";
import type { BoxLabel } from "./paper-label";
import { PrinterScene, type PrinterEnd } from "./printer-scene";

/** An order prints one label for each of its boxes. */
const boxLabels = (order: Order): BoxLabel[] => Array.from({ length: orderBoxes(order) }, (_, at) => ({ order, box: at + 1, of: orderBoxes(order) }));

/**
 * What covers the ship window while its run goes out: the labels roll out of a
 * printer as long as the real file is being made. No step of the run waits for
 * it, and a run that fails gives the window back.
 */
export function LabelPrinter({ ref, printing, file, packed, progress, from }: {
    /** Set while the printer is in the picture. */
    ref?: Ref<PrinterEnd>;
    printing: boolean;
    /** Null until it is settled which orders are in it. */
    file: LabelsFile | null;
    /** The parcels were packed before their labels. */
    packed: boolean;
    /** What the run is doing after the file: its words, and how much of it is done (0 to 1). */
    progress: { text: string; share: number } | null;
    /** The pressed button. */
    from: RefObject<HTMLElement | null>;
}) {
    const orders = file?.orders;
    const labels = useMemo(() => (orders ?? []).flatMap(boxLabels), [orders]);
    return (
        <AnimatePresence>
            {printing && (
                <motion.div key="printer" className="absolute inset-0 z-10" exit={{ opacity: 0 }} transition={{ duration: MOTION.base }}>
                    <PrinterScene ref={ref} labels={labels} here={file?.here ?? false} packed={packed} progress={progress} from={from} />
                </motion.div>
            )}
        </AnimatePresence>
    );
}

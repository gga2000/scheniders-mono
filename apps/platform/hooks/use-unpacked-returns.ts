"use client";

import { useCallback, useState } from "react";
import { countPlaces, unpackedPieces, type PieceTotals, type UnpackedParcel } from "@/lib/returns/unpacked";

interface UnpackBatch {
    id: number;
    parcels: readonly UnpackedParcel[];
}

/**
 * What the returns page shows being unpacked: the parcels just taken in, and
 * how many pieces went to each place since the page was opened. Parcels filed
 * while a window still covers the page wait and are shown together.
 */
export function useUnpackedReturns() {
    const [taken, setTaken] = useState<ReadonlyMap<string, UnpackedParcel>>(() => new Map());
    const [batch, setBatch] = useState<UnpackBatch | null>(null);
    const [playing, setPlaying] = useState(false);

    const add = useCallback((parcels: readonly UnpackedParcel[]) => {
        if (parcels.length === 0) return;
        setTaken((before) => new Map([...before, ...parcels.map((p) => [p.orderId, p] as const)]));
        setBatch((before) => ({
            id: (before?.id ?? 0) + 1,
            parcels: before && !playing ? [...before.parcels, ...parcels] : parcels,
        }));
        setPlaying(false);
    }, [playing]);

    /** An undone return is out of the count, and out of the picture if it was still to be shown. */
    const remove = useCallback((orderId: string) => {
        setTaken((before) => new Map([...before].filter(([id]) => id !== orderId)));
        setBatch((before) => (before?.parcels.some((p) => p.orderId === orderId) ? null : before));
    }, []);

    const started = useCallback(() => setPlaying(true), []);
    const done = useCallback(() => { setBatch(null); setPlaying(false); }, []);

    const totals: PieceTotals = countPlaces(unpackedPieces([...taken.values()]));
    return { batch, totals, add, remove, started, done };
}

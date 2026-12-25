"use client";

import { useEffect, useMemo } from "react";

/** A picture still in the phone's memory, not in the store yet. */
export function BlobImg({ blob, className }: { blob: Blob; className?: string }) {
    const src = useMemo(() => URL.createObjectURL(blob), [blob]);
    useEffect(() => () => URL.revokeObjectURL(src), [src]);
    // eslint-disable-next-line @next/next/no-img-element -- it has no address next/image could resize it from
    return <img src={src} alt="" className={className} />;
}

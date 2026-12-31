"use client";

import { useEffect, useState } from "react";

const HALF_A_MINUTE = 30_000;

/** The clock, read again every half minute. */
export function useNow(): Date {
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const timer = setInterval(() => setNow(new Date()), HALF_A_MINUTE);
        return () => clearInterval(timer);
    }, []);
    return now;
}

"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

interface PhoneBarTailProps {
    children: ReactNode;
    /** What the page under the row lists. When it changes, a page scrolled past the row starts again from its first line. */
    listKey: string;
}

/**
 * A page's own row that stays under the phone's top bar while the page
 * scrolls. Once it touches the bar it takes over the bar's line and shadow
 * (globals.css, .phone-bar-tail), so the two read as one surface.
 */
export function PhoneBarTail({ children, listKey }: PhoneBarTailProps) {
    const mark = useRef<HTMLDivElement>(null);
    const row = useRef<HTMLDivElement>(null);
    const [stuck, setStuck] = useState(false);

    useEffect(() => {
        if (!mark.current || !row.current) return;
        const barHeight = Math.ceil(parseFloat(getComputedStyle(row.current).top) || 0);
        const observer = new IntersectionObserver(
            ([entry]) => setStuck(!entry.isIntersecting && entry.boundingClientRect.top <= barHeight),
            { rootMargin: `-${barHeight}px 0px 0px 0px` },
        );
        observer.observe(mark.current);
        return () => observer.disconnect();
    }, []);

    const shownFor = useRef(listKey);
    useLayoutEffect(() => {
        if (shownFor.current === listKey) return;
        shownFor.current = listKey;
        if (!stuck || !mark.current || !row.current) return;
        const barHeight = parseFloat(getComputedStyle(row.current).top) || 0;
        window.scrollTo({ top: window.scrollY + mark.current.getBoundingClientRect().top - barHeight, behavior: "instant" });
    }, [listKey, stuck]);

    return (
        <>
            <div ref={mark} aria-hidden="true" className="h-px" />
            <div ref={row} data-stuck={stuck} className="phone-bar-tail -mt-px">
                {children}
            </div>
        </>
    );
}

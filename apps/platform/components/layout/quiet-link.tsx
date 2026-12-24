"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { whenPageQuiet } from "@/lib/page-quiet";
import { worthFetchingAhead } from "@/lib/usual-pages";

/** `prefetch` is not offered: when a page is fetched ahead is decided here. */
export interface QuietLinkProps extends Omit<React.ComponentProps<typeof Link>, "prefetch" | "href" | "ref"> {
    href: string;
}

/**
 * A link that gets its page ready ahead of a click, but only once the page it
 * is on has its own data: a page is hundreds of kilobytes of code, and on a
 * slow link next/link's own prefetch made the figures the merchant was waiting
 * for arrive after it. Only the pages this device opened lately are fetched
 * that way. Pointing at any link still fetches it at once.
 */
export function QuietLink({ href, onMouseEnter, onTouchStart, onFocus, ...props }: QuietLinkProps) {
    const router = useRouter();
    const queryClient = useQueryClient();
    // The page's reads start once the shop is known; before that "nothing in flight" means nothing.
    const { tenantId } = useAuth();
    const [prefetched, setPrefetched] = useState<string | null>(null);
    const linkRef = useRef<HTMLAnchorElement>(null);
    const done = prefetched === href;

    const prefetch = useCallback(() => {
        if (done) return;
        router.prefetch(href);
        setPrefetched(href);
    }, [done, href, router]);

    useEffect(() => {
        if (done || !tenantId || !linkRef.current) return;

        let cancelWait: (() => void) | null = null;
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0].isIntersecting) {
                    observer.disconnect();
                    if (worthFetchingAhead(href, window.location.pathname)) cancelWait = whenPageQuiet(queryClient, prefetch);
                }
            },
            { rootMargin: "50px" }, // Slightly before it enters the viewport
        );
        observer.observe(linkRef.current);

        return () => {
            observer.disconnect();
            cancelWait?.();
        };
    }, [done, href, prefetch, queryClient, tenantId]);

    return (
        <Link
            {...props}
            ref={linkRef}
            href={href}
            prefetch={false}
            onMouseEnter={(e) => { onMouseEnter?.(e); prefetch(); }}
            onTouchStart={(e) => { onTouchStart?.(e); prefetch(); }}
            onFocus={(e) => { onFocus?.(e); prefetch(); }}
        />
    );
}

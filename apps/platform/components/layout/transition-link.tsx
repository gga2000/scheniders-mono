"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, ReactNode, useTransition, useState, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { whenPageQuiet } from "@/lib/page-quiet";
import { useAuth } from "@/components/auth/auth-provider";
import { useQueryClient } from "@tanstack/react-query";

/** `prefetch` is not offered: when a page is fetched ahead is decided here. */
interface TransitionLinkProps extends Omit<React.ComponentProps<typeof Link>, "prefetch"> {
    children: ReactNode;
    href: string;
    onMouseEnter?: () => void;
    onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
}

export function TransitionLink({ children, href, onMouseEnter, onClick, className, ...props }: TransitionLinkProps) {
    const router = useRouter();
    const [isPending, startTransition] = useTransition();
    const queryClient = useQueryClient();
    // The page's reads start once the shop is known; before that "nothing in flight" means nothing.
    const { tenantId } = useAuth();
    const [hasPrefetched, setHasPrefetched] = useState(false);
    const linkRef = useRef<HTMLAnchorElement>(null);

    const handleNavigate = useCallback(
        (e: React.MouseEvent<HTMLAnchorElement>) => {
            if (onClick) {
                onClick(e);
            }
            
            // Allow next/link to handle the actual routing natively
            // We just trigger a transition to show the loading spinner state
            startTransition(() => {
                // Do nothing payload - Next.js Link inherently handles the soft route transition inline
            });
        },
        [onClick]
    );

    const handlePrefetch = useCallback(() => {
        if (onMouseEnter) {
            onMouseEnter();
        }

        // Predict intent: High probability the user will click soon.
        if (!hasPrefetched) {
            // Let Next.js prefetch the RSC payload for the page
            router.prefetch(href as string);
            setHasPrefetched(true);
        }
    }, [href, onMouseEnter, router, hasPrefetched]);

    // A link on screen gets its page ready ahead of a click, but only once this
    // page has its own data: the sidebar's pages are over a megabyte of code,
    // and on a slow link they used to arrive before the figures the merchant
    // was waiting for. Pointing at a link still fetches it at once.
    useEffect(() => {
        if (hasPrefetched || !tenantId || !linkRef.current) return;

        let cancelWait: (() => void) | null = null;
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0].isIntersecting) {
                    observer.disconnect();
                    cancelWait = whenPageQuiet(queryClient, () => {
                        router.prefetch(href as string);
                        setHasPrefetched(true);
                    });
                }
            },
            { rootMargin: "50px" } // Prefetch slightly before it enters the viewport
        );

        observer.observe(linkRef.current);

        return () => {
            observer.disconnect();
            cancelWait?.();
        };
    }, [href, hasPrefetched, router, queryClient, tenantId]);

    return (
        <Link
            ref={linkRef}
            href={href}
            onMouseEnter={handlePrefetch}
            onTouchStart={handlePrefetch} // Predict intent on mobile touch start
            onFocus={handlePrefetch} // Also prefetch on keyboard focus
            onClick={handleNavigate}
            prefetch={false} // Fetched ahead by the handlers and the observer above
            className={cn(
                className,
                isPending && "opacity-80 scale-[0.98] pointer-events-none transition-all duration-200"
            )}
            {...props}
        >
            {children}
            {isPending && (
                <div className="absolute right-3 top-1/2 -translate-y-1/2 w-3 h-3 border-2 border-[var(--primary)] border-t-transparent rounded-full animate-spin" />
            )}
        </Link>
    );
}

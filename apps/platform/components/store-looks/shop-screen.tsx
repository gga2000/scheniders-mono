"use client";

import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { pageShownIn } from "@scheniders/shared/look-shop";

/** One page of a shop, asked for once. */
export interface ShopVisit {
    /** Its own for every visit: the same address asked for again is another one. */
    id: string;
    src: string;
}

/** The shop's page in a frame. It stands once it says which page it shows, or
 *  has loaded whole, whichever comes first. */
function ShopFrame({ visit, title, still, stands, onStand, onPage }: {
    visit: ShopVisit;
    title: string;
    still: boolean;
    stands: boolean;
    onStand: () => void;
    onPage: (shown: string) => void;
}) {
    const frame = useRef<HTMLIFrameElement>(null);
    // Walking on inside the frame changes what it shows, never where it was opened.
    const [src] = useState(visit.src);
    const heard = useEffectEvent((shown: string) => {
        onStand();
        onPage(shown);
    });
    useEffect(() => {
        const listen = (event: MessageEvent) => {
            if (!frame.current || event.source !== frame.current.contentWindow) return;
            const shown = pageShownIn(event.data);
            if (shown !== null) heard(shown);
        };
        window.addEventListener("message", listen);
        return () => window.removeEventListener("message", listen);
    }, []);

    return (
        <iframe
            ref={frame}
            src={src}
            title={title}
            // The shop itself, and no way out of its frame: no new windows, no taking over this app's tab.
            sandbox="allow-scripts allow-same-origin allow-forms"
            onLoad={onStand}
            className="looks-frame"
            data-stands={stands || undefined}
            inert={still || !stands}
            scrolling={still ? "no" : undefined}
        />
    );
}

/**
 * A shop on a screen that it fills. Going to another page of it, or dressing
 * it again, keeps the page that stands until the next one does. Give another
 * shop a `key` of its own: it starts from `waiting` again.
 */
export function ShopScreen({ visit, title, waiting, busy = false, still = false, onPage }: {
    /** Null while the shop is being made ready. */
    visit: ShopVisit | null;
    /** What the frame is, for screen readers. */
    title: string;
    /** On the screen until the shop's first page stands. */
    waiting: ReactNode;
    /** The next page is still being made. */
    busy?: boolean;
    /** Only to look at: nothing in it scrolls or can be pressed. */
    still?: boolean;
    onPage?: (shown: string) => void;
}) {
    const [stood, setStood] = useState<ShopVisit | null>(null);
    const coming = visit && visit.id !== stood?.id ? visit : null;
    const frames = [stood, coming].filter((v) => v !== null);

    return (
        <div className="looks-screen">
            {frames.map((v) => (
                <ShopFrame
                    key={v.id}
                    visit={v}
                    title={title}
                    still={still}
                    stands={v.id === stood?.id}
                    onStand={() => setStood(v)}
                    // The page being left can still speak: only the latest visit says where the merchant is.
                    onPage={(shown) => v.id === visit?.id && onPage?.(shown)}
                />
            ))}
            <div className="looks-waiting" data-gone={stood !== null || undefined} aria-hidden="true">
                {waiting}
            </div>
            {(busy || coming !== null) && (
                <div className="looks-loading" aria-hidden="true">
                    <i className="motion-sweep" />
                </div>
            )}
        </div>
    );
}

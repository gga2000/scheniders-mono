"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { PhoneMorePage } from "@/components/mobile/more/phone-more-page";
import { useIsMobile } from "@/hooks/use-mobile";

/** The phone app's More tab. A computer has the sidebar for all of this, so it goes Home. */
export default function MorePage() {
    const isMobile = useIsMobile();
    const router = useRouter();
    // Asked of the window itself: on the page the server sent, useIsMobile starts as "not a phone".
    useEffect(() => {
        const wide = window.matchMedia("(min-width: 768px)");
        const leave = () => { if (wide.matches) router.replace("/dashboard"); };
        leave();
        wide.addEventListener("change", leave);
        return () => wide.removeEventListener("change", leave);
    }, [router]);
    return isMobile ? <PhoneMorePage /> : null;
}

"use client";

import { forwardRef } from "react";
import * as ToastPrimitive from "@radix-ui/react-toast";
import { motion } from "framer-motion";
import { MOTION, SPRING_MOVE } from "@scheniders/ui/motion";
import { variantConfig } from "@/components/ui/toast";
import { useTextDir } from "@/hooks/use-language";
import { dismissToast, type Toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

interface PhoneToastProps {
    toast: Toast;
    title: string;
    description?: string;
    /** Only the newest message shows; an older one comes back when it leaves. */
    newest: boolean;
}

/**
 * A message on a phone: one solid line at the very top, in the strip an open
 * sheet leaves free, so it hides neither the order nor the button under the
 * thumb. Swipe it up to send it away.
 */
export const PhoneToast = forwardRef<HTMLLIElement, PhoneToastProps>(function PhoneToast({ toast, title, description, newest }, ref) {
    const dir = useTextDir();
    const { icon, iconBg, accentColor } = variantConfig[toast.variant ?? "default"];

    return (
        <ToastPrimitive.Root
            asChild
            forceMount
            open={toast.open}
            duration={toast.duration}
            onOpenChange={(open) => { if (!open) dismissToast(toast.id); }}
        >
            <motion.li
                ref={ref}
                dir={dir}
                inert={!newest}
                initial={{ opacity: 0, y: -56 }}
                animate={{ opacity: newest ? 1 : 0, y: 0 }}
                exit={{ opacity: 0, y: -56, transition: { duration: MOTION.exit } }}
                transition={SPRING_MOVE}
                className="pointer-events-auto absolute inset-x-2 top-[max(6px,env(safe-area-inset-top))] flex min-h-[52px] touch-none items-center gap-3 rounded-[20px] bg-[var(--card-bg)] py-1.5 pe-1.5 ps-2.5 text-foreground shadow-[0_10px_30px_rgba(29,23,21,0.22),0_0_0_1px_rgba(29,23,21,0.06)]"
            >
                <span aria-hidden="true" className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-full [&_svg]:h-[18px] [&_svg]:w-[18px]", iconBg, accentColor)}>{icon}</span>
                <div className="min-w-0 flex-1">
                    <ToastPrimitive.Title className="flex items-center gap-1.5 text-[15px] font-bold leading-[1.35]">
                        <span dir="auto" className={cn("min-w-0 text-start", description ? "truncate" : "line-clamp-3")}>{title}</span>
                        {toast.count && toast.count > 1 && <span className="shrink-0 rounded-full bg-foreground/10 px-1.5 text-[12px] font-bold tabular-nums">{toast.count}</span>}
                    </ToastPrimitive.Title>
                    {description && <ToastPrimitive.Description dir="auto" className="line-clamp-3 text-start text-[14px] leading-[1.35] text-[var(--foreground-muted)]">{description}</ToastPrimitive.Description>}
                </div>
                {toast.action && (
                    <ToastPrimitive.Action asChild altText={toast.action.label}>
                        <button type="button" onClick={toast.action.onClick} className="min-h-[44px] shrink-0 rounded-[15px] bg-foreground/[0.07] px-4 text-[15px] font-extrabold text-foreground active:scale-[0.97]">{toast.action.label}</button>
                    </ToastPrimitive.Action>
                )}
            </motion.li>
        </ToastPrimitive.Root>
    );
});

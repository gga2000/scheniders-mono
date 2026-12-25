"use client";

import * as React from "react";
import * as ToastPrimitive from "@radix-ui/react-toast";
import { motion } from "framer-motion";
import { X, AlertTriangle, XCircle, Info, RotateCcw, Loader2 } from "lucide-react";
import { DrawnTick } from "@scheniders/ui/drawn-tick";
import { MOTION, SPRING_MOVE } from "@scheniders/ui/motion";
import { cn } from "@/lib/utils";
import type { NoticePlace } from "@/hooks/use-notice-place";
import type { ToastVariant } from "@/hooks/use-toast";
import { useLanguage } from "@/hooks/use-language";

/* ============================================
   Toast Viewport
   ============================================ */
interface ToastViewportProps extends React.ComponentPropsWithoutRef<typeof ToastPrimitive.Viewport> {
    place?: NoticePlace;
    /** Height of a bar fixed to the bottom of the screen, so a notice down there stands above it. */
    barHeight?: number;
}

export const ToastViewport = React.forwardRef<
    React.ComponentRef<typeof ToastPrimitive.Viewport>,
    ToastViewportProps
>(({ className, place = "corner", barHeight = 0, style, ...props }, ref) => (
    <ToastPrimitive.Viewport
        ref={ref}
        data-place={place}
        className={cn(
            "toast-viewport",
            "fixed z-[100] max-h-screen w-full p-4 sm:p-0 pointer-events-none sm:max-w-[380px]",
            place === "bottom"
                ? "left-1/2 -translate-x-1/2 bottom-[calc(1.25rem+var(--bar))]"
                : "top-0 left-0 sm:left-auto sm:top-5 sm:right-5",
            className
        )}
        style={{ ...style, ["--bar" as string]: `${barHeight}px` }}
        {...props}
    />
));
ToastViewport.displayName = "ToastViewport";

/* ============================================
   Variant Configuration — Warm Palette
   Uses the app's pastel status colors
   ============================================ */
export const variantConfig: Record<ToastVariant, {
    icon: React.ReactNode;
    accentColor: string;
    iconBg: string;
    progressColor: string;
}> = {
    default: {
        icon: <Info className="h-[14px] w-[14px]" />,
        accentColor: "text-[#5B8DEF]",
        iconBg: "bg-[#EFF6FF]",
        progressColor: "bg-[#A6C8FF]",
    },
    success: {
        icon: <DrawnTick className="h-[14px] w-[14px]" />,
        accentColor: "text-[#2D8A56]",
        iconBg: "bg-[#ECFCCB]/80",
        progressColor: "bg-[#C0EBA6]",
    },
    error: {
        icon: <XCircle className="h-[14px] w-[14px]" />,
        accentColor: "text-[#C94058]",
        iconBg: "bg-[#FFF1F2]",
        progressColor: "bg-[#F4C7CF]",
    },
    warning: {
        icon: <AlertTriangle className="h-[14px] w-[14px]" />,
        accentColor: "text-[#B8860B]",
        iconBg: "bg-[#FFFBEB]",
        progressColor: "bg-[#FBE38E]",
    },
    loading: {
        icon: <Loader2 className="h-[14px] w-[14px] animate-spin" />,
        accentColor: "text-[#6366F1] dark:text-[#818CF8]",
        iconBg: "bg-[#EEF2FF] dark:bg-[#3730A3]/20",
        progressColor: "bg-[#A5B4FC]",
    },
};

/* ============================================
   Toast Root
   ============================================ */
interface ToastProps
    extends React.ComponentPropsWithoutRef<typeof ToastPrimitive.Root> {
    variant?: ToastVariant;
    index?: number;
    place?: NoticePlace;
}

export const Toast = React.forwardRef<
    React.ComponentRef<typeof ToastPrimitive.Root>,
    ToastProps
>(({ className, variant = "default", index = 0, place = "corner", children, ...props }, ref) => {
    const config = variantConfig[variant];
    const atBottom = place === "bottom";
    const { t } = useLanguage();

    return (
        <ToastPrimitive.Root ref={ref} asChild forceMount {...props}>
            <motion.li
                // Its size only: a notice that gives way to a window must not fly across it.
                layout="size"
                initial={{ opacity: 0, y: -12, scale: 0.96 }}
                animate={{
                    opacity: index > 2 ? 0 : 1,
                    // Older ones look out from behind the newest, away from the screen's edge.
                    y: index * (atBottom ? -18 : 18),
                    scale: 1 - (index * 0.05),
                    zIndex: 100 - index
                }}
                exit={{ opacity: 0, x: 24, transition: { duration: MOTION.exit } }}
                transition={SPRING_MOVE}
                className={cn(
                    "toast-card group pointer-events-auto absolute left-0 w-full",
                    atBottom ? "bottom-0" : "top-0",
                    "flex w-full overflow-hidden rounded-2xl",
                    "p-3.5 pl-4 items-center gap-3",
                    // Frosted glass effect
                    "bg-white/70 dark:bg-zinc-900/70 backdrop-blur-xl",
                    "border border-white/40 dark:border-white/10",
                    "shadow-[0_8px_32px_rgba(0,0,0,0.08),0_2px_8px_rgba(0,0,0,0.04)]",
                    className
                )}
            >
                {/* Left Accent Bar */}
                <div className={cn(
                    "absolute left-0 top-0 bottom-0 w-[3px] rounded-l-2xl",
                    config.progressColor
                )} />

                {/* Icon */}
                <div className={cn(
                    "shrink-0 flex items-center justify-center w-8 h-8 rounded-xl",
                    config.iconBg,
                    config.accentColor
                )}>
                    {config.icon}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0 pr-5">
                    {children}
                </div>

                {/* Slim Progress Bar at bottom */}
                <div
                    className={cn(
                        "absolute bottom-0 left-0 h-[2px] w-full origin-left animate-toast-progress opacity-40 group-hover:[animation-play-state:paused]",
                        config.progressColor
                    )}
                    style={{ animationDuration: `${props.duration || 5000}ms` }}
                />

                {/* Close */}
                <ToastPrimitive.Close
                    className={cn(
                        "absolute right-2.5 top-1/2 -translate-y-1/2",
                        "rounded-lg p-1.5 opacity-0 transition-all duration-200",
                        "hover:bg-[#F5F0E8] group-hover:opacity-100 dark:hover:bg-white/10",
                        "text-[#6B6B6B] hover:text-[#1E1E1E] dark:text-zinc-400 dark:hover:text-zinc-100",
                        "focus-visible:opacity-100 focus-visible:outline-none"
                    )}
                    aria-label={t("common.close", "Close")}
                >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                </ToastPrimitive.Close>
            </motion.li>
        </ToastPrimitive.Root>
    );
});
Toast.displayName = "Toast";

/* ============================================
   Toast Title
   ============================================ */
export const ToastTitle = React.forwardRef<
    React.ComponentRef<typeof ToastPrimitive.Title>,
    React.ComponentPropsWithoutRef<typeof ToastPrimitive.Title>
>(({ className, ...props }, ref) => (
    <ToastPrimitive.Title
        ref={ref}
        className={cn(
            "text-[13px] font-semibold text-[#1E1E1E] dark:text-zinc-100 leading-tight tracking-[-0.01em]",
            className
        )}
        {...props}
    />
));
ToastTitle.displayName = "ToastTitle";

/* ============================================
   Toast Description
   ============================================ */
export const ToastDescription = React.forwardRef<
    React.ComponentRef<typeof ToastPrimitive.Description>,
    React.ComponentPropsWithoutRef<typeof ToastPrimitive.Description>
>(({ className, ...props }, ref) => (
    <ToastPrimitive.Description
        ref={ref}
        className={cn(
            "text-[12px] text-[#6B6B6B] dark:text-zinc-400 mt-0.5 leading-relaxed line-clamp-1",
            className
        )}
        {...props}
    />
));
ToastDescription.displayName = "ToastDescription";

/* ============================================
   Toast Action Button (Undo, etc.)
   ============================================ */
export const ToastAction = React.forwardRef<
    HTMLButtonElement,
    React.ButtonHTMLAttributes<HTMLButtonElement> & { altText?: string; isUndo?: boolean }
>(({ className, altText, isUndo, ...props }, ref) => (
    <button
        ref={ref}
        className={cn(
            "shrink-0 mt-1.5 inline-flex h-7 items-center justify-center rounded-lg px-3",
            "text-[12px] font-medium transition-all duration-200",
            "bg-[#F5F0E8] hover:bg-[#E8E2D8] text-[#1E1E1E] dark:bg-white/10 dark:hover:bg-white/15 dark:text-zinc-100",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FBE38E]",
            "active:scale-[0.97]",
            className
        )}
        {...props}
    >
        {isUndo && <RotateCcw className="mr-1.5 h-3 w-3" />}
        {props.children}
    </button>
));
ToastAction.displayName = "ToastAction";

export const ToastProvider = ToastPrimitive.Provider;

"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@scheniders/shared";
import { FocusReturnContent } from "./focus-return";
import { createContext, forwardRef, ComponentPropsWithoutRef, ElementRef, useContext, useState, useRef, useEffect } from "react";
import { motion, useDragControls, useMotionValue, useTransform, PanInfo, AnimatePresence, type DragControls } from "framer-motion";
import { DEFAULT_TRANSITION, EASE_MOVE, MOTION, SPRING_MOVE } from "./motion";
import { useBackCloses } from "./use-back-closes";

const Dialog = DialogPrimitive.Root;
const DialogTrigger = DialogPrimitive.Trigger;
const DialogPortal = DialogPrimitive.Portal;
const DialogClose = DialogPrimitive.Close;

/**
 * The word a screen reader says for the close (X) button. An app supplies its
 * own language's word once, around its tree: `<DialogCloseLabel value={t("common.close")}>`.
 * Without it the button says "Close".
 */
const DialogCloseLabelContext = createContext("Close");
const DialogCloseLabel = DialogCloseLabelContext.Provider;

function CloseButtonLabel() {
    return <span className="sr-only">{useContext(DialogCloseLabelContext)}</span>;
}

// The blur is for computers only: redrawing a full-screen blur on every frame
// of the entrance is the one thing here a cheap phone can't keep up with.
const DialogOverlay = forwardRef<
    ElementRef<typeof DialogPrimitive.Overlay>,
    ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
    <DialogPrimitive.Overlay
        ref={ref}
        className={cn(
            "fixed inset-0 z-50 bg-black/40 md:backdrop-blur-sm data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out data-[state=closed]:pointer-events-none",
            className
        )}
        {...props}
    />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

/**
 * A click on a portal-rendered control (a date picker's popup, marked
 * `data-portal-ignore="true"`) lands outside the dialog's own element. It must
 * not close the dialog.
 */
function keepOpenForPortals(e: { target: EventTarget | null; preventDefault: () => void }) {
    const target = e.target as HTMLElement | null;
    if (target?.closest('[data-portal-ignore="true"]')) e.preventDefault();
}

// Standard dialog content (existing behavior)
interface DialogContentProps extends ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
    hideCloseButton?: boolean;
    /** The window's own parts set their padding and run to its edges (a footer band, a side panel). */
    flush?: boolean;
}

const DialogContent = forwardRef<
    ElementRef<typeof DialogPrimitive.Content>,
    DialogContentProps
>(({ className, children, hideCloseButton = false, flush = false, ...props }, ref) => (
    <DialogPortal>
        <DialogOverlay />
        <FocusReturnContent
            ref={ref}
            aria-describedby={props["aria-describedby"] ?? undefined}
            // Prevent dialog from closing when clicking on portal-rendered components (like DateTimePicker)
            onPointerDownOutside={keepOpenForPortals}
            onInteractOutside={keepOpenForPortals}
            className={cn(
                // Mobile: Full screen with safe areas
                "fixed inset-0 z-50 md:inset-auto",
                "md:left-[50%] md:top-[50%] md:translate-x-[-50%] md:translate-y-[-50%]",
                // Styling
                "bg-[var(--card-bg)] shadow-xl duration-200",
                "md:rounded-[24px] md:border md:border-[var(--card-border)]",
                // Size constraints
                "w-full md:max-w-3xl md:max-h-[90vh]",
                // CRITICAL: overflow-hidden clips scrollbar to rounded corners
                "overflow-hidden flex flex-col",
                // Animation
                "data-[state=open]:animate-window-in",
                className
            )}
            {...props}
        >
            {/* Inner scrollable area — stays inside the rounded clip */}
            <div
                className={cn("flex-1 overflow-y-auto", !flush && "p-4 md:p-6")}
                style={{
                    paddingTop: `max(${flush ? "0px" : "1rem"}, env(safe-area-inset-top))`,
                    paddingBottom: `max(${flush ? "0px" : "1rem"}, env(safe-area-inset-bottom))`,
                }}
            >
                {children}
            </div>
            {!hideCloseButton && (
                <DialogPrimitive.Close className="absolute right-3 top-3 md:right-4 md:top-4 rounded-xl p-2.5 md:p-2 text-[var(--foreground-muted)] transition-all hover:text-foreground hover:bg-[var(--background)] focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)] disabled:pointer-events-none touch-target">
                    <X className="h-5 w-5 md:h-5 md:w-5" />
                    <CloseButtonLabel />
                </DialogPrimitive.Close>
            )}
        </FocusReturnContent>
    </DialogPortal>
));
DialogContent.displayName = DialogPrimitive.Content.displayName;

/**
 * A bare dialog surface for a window that lays out its own header, scrolling
 * body and footer (the order window). Unlike DialogContent it adds no padding,
 * no inner scroll area and no close button, and its overlay can be restyled.
 * The caller sets position and size through `className`.
 */
interface DialogWindowContentProps extends ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
    overlayClassName?: string;
}

const DialogWindowContent = forwardRef<
    ElementRef<typeof DialogPrimitive.Content>,
    DialogWindowContentProps
>(({ className, overlayClassName, children, ...props }, ref) => (
    <DialogPortal>
        <DialogOverlay className={overlayClassName} />
        <FocusReturnContent
            ref={ref}
            aria-describedby={props["aria-describedby"] ?? undefined}
            onPointerDownOutside={keepOpenForPortals}
            onInteractOutside={keepOpenForPortals}
            className={cn(
                "fixed z-50 flex flex-col overflow-hidden bg-[var(--card-bg)] duration-200",
                "data-[state=open]:animate-window-in",
                className
            )}
            {...props}
        >
            {children}
        </FocusReturnContent>
    </DialogPortal>
));
DialogWindowContent.displayName = "DialogWindowContent";

// Bottom Sheet Content - Mobile-First with Swipe Gestures
interface BottomSheetContentProps extends ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
    onClose?: () => void;
    hideCloseButton?: boolean;
    /**
     * The sheet's own parts lay out its header, scrolling body and footer and
     * run to its edges: no handle, close button, inner scroller or padding.
     * Only a BottomSheetGrip inside it pulls the sheet down, so the body
     * scrolls without the sheet moving under the thumb. It is force-mounted:
     * render it inside <AnimatePresence> while the dialog is open, and it
     * slides away on close instead of vanishing.
     */
    flush?: boolean;
}

const BottomSheetDragContext = createContext<DragControls | null>(null);

/** The part of a `flush` bottom sheet that pulls it down: its header. */
function BottomSheetGrip({ className, ...props }: ComponentPropsWithoutRef<"div">) {
    const drag = useContext(BottomSheetDragContext);
    return <div onPointerDown={(event) => drag?.start(event)} className={cn("touch-none", className)} {...props} />;
}

const BottomSheetContent = forwardRef<
    ElementRef<typeof DialogPrimitive.Content>,
    BottomSheetContentProps
>(({ className, children, onClose, hideCloseButton = false, flush = false, ...props }, ref) => {
    const y = useMotionValue(0);
    const dragControls = useDragControls();
    const [isDragging, setIsDragging] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);
    useBackCloses(onClose);

    // Calculate backdrop opacity based on drag position
    const backdropOpacity = useTransform(y, [0, 400], [0.4, 0]);

    // Threshold for dismissal (in pixels)
    const DISMISS_THRESHOLD = 150;

    const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
        setIsDragging(false);

        // If dragged down past threshold or with high velocity, dismiss
        if (info.offset.y > DISMISS_THRESHOLD || info.velocity.y > 500) {
            onClose?.();
        }
    };

    const handleDragStart = () => {
        setIsDragging(true);
    };

    return (
        <DialogPortal forceMount={flush || undefined}>
            {/* Custom Overlay with animated opacity */}
            <motion.div
                className={cn("fixed inset-0 z-50 bg-black", !flush && "backdrop-blur-sm")}
                style={{ opacity: backdropOpacity }}
                onClick={onClose}
                initial={{ opacity: 0 }}
                animate={{ opacity: 0.4 }}
                exit={{ opacity: 0 }}
            />

            <FocusReturnContent
                ref={ref}
                forceMount={flush || undefined}
                aria-describedby={props["aria-describedby"] ?? undefined}
                asChild
                // A sheet full of buttons opens with the focus on itself, not with a ring around its first button.
                onOpenAutoFocus={flush ? (e) => { e.preventDefault(); containerRef.current?.focus({ preventScroll: true }); } : undefined}
                // Prevent dialog from closing when clicking on portal-rendered components (like DateTimePicker)
                onPointerDownOutside={(e) => {
                    const target = e.target as HTMLElement;
                    const portalElement = target.closest('[data-portal-ignore="true"]');
                    if (portalElement) {
                        e.preventDefault();
                    }
                }}
                onInteractOutside={(e) => {
                    const target = e.target as HTMLElement;
                    const portalElement = target.closest('[data-portal-ignore="true"]');
                    if (portalElement) {
                        e.preventDefault();
                    }
                }}
                {...props}
            >
                <motion.div
                    ref={containerRef}
                    data-modal-focus={flush ? "" : undefined}
                    className={cn(
                        // Bottom sheet positioning
                        "fixed bottom-0 left-0 right-0 z-50",
                        // Rounded top corners
                        "rounded-t-[28px]",
                        // Background and shadow
                        "bg-[var(--card-bg)] shadow-[0_-10px_60px_rgba(0,0,0,0.2)]",
                        // Max height
                        "max-h-[92vh]",
                        // Overflow
                        "overflow-hidden flex flex-col",
                        flush && "outline-none",
                        className
                    )}
                    style={{
                        y,
                        paddingBottom: flush ? undefined : "max(1rem, env(safe-area-inset-bottom))",
                    }}
                    initial={{ y: "100%" }}
                    animate={{ y: 0 }}
                    exit={{ y: "100%", transition: { duration: MOTION.base, ease: EASE_MOVE } }}
                    transition={SPRING_MOVE}
                    drag="y"
                    dragListener={!flush}
                    dragControls={dragControls}
                    dragConstraints={{ top: 0, bottom: 0 }}
                    dragElastic={{ top: 0, bottom: 0.5 }}
                    onDragStart={handleDragStart}
                    onDragEnd={handleDragEnd}
                >
                    {flush ? (
                        <BottomSheetDragContext.Provider value={dragControls}>{children}</BottomSheetDragContext.Provider>
                    ) : (
                        <>
                            {/* Drag Handle */}
                            <div className="flex-shrink-0 pt-3 pb-2 cursor-grab active:cursor-grabbing">
                                <div className="w-12 h-1.5 bg-gray-300 rounded-full mx-auto" />
                            </div>

                            {/* Close button - positioned absolutely */}
                            {!hideCloseButton && (
                                <DialogPrimitive.Close className="absolute right-3 top-3 rounded-xl p-2.5 text-[var(--foreground-muted)] transition-all hover:text-foreground hover:bg-[var(--background)] focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)] disabled:pointer-events-none z-10">
                                    <X className="h-5 w-5" />
                                    <CloseButtonLabel />
                                </DialogPrimitive.Close>
                            )}

                            {/* Scrollable content */}
                            <div
                                className="flex-1 overflow-y-auto overscroll-contain px-4 pb-4"
                                onTouchStart={(e) => {
                                    // Prevent drag from interfering with scroll
                                    const target = e.currentTarget;
                                    if (target.scrollTop > 0) {
                                        e.stopPropagation();
                                    }
                                }}
                            >
                                {children}
                            </div>
                        </>
                    )}
                </motion.div>
            </FocusReturnContent>
        </DialogPortal>
    );
});
BottomSheetContent.displayName = "BottomSheetContent";

/**
 * Side sheet: a full-height panel anchored to the right edge (the app is LTR in
 * every locale), with the same dialog semantics as DialogContent: role="dialog",
 * aria-modal, a focus trap, Escape and outside-click to close, and focus handed
 * back on close. It is force-mounted so the caller drives the enter and exit
 * animation: render it inside <AnimatePresence> while the dialog is open.
 */
interface SheetContentProps extends ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
    overlayClassName?: string;
}

const SheetContent = forwardRef<
    ElementRef<typeof DialogPrimitive.Content>,
    SheetContentProps
>(({ className, children, overlayClassName, ...props }, ref) => (
    <DialogPortal forceMount>
        <DialogPrimitive.Overlay forceMount asChild>
            <motion.div
                // Light and unblurred: the page behind a side sheet stays readable.
                className={cn("fixed inset-0 z-50 bg-black/25", overlayClassName)}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={DEFAULT_TRANSITION}
            />
        </DialogPrimitive.Overlay>
        <FocusReturnContent ref={ref} forceMount asChild aria-modal="true" {...props}>
            <motion.div
                className={cn(
                    "fixed inset-y-0 right-0 z-50 flex flex-col w-full max-w-[600px] overflow-hidden",
                    "bg-[var(--card-bg)] border-l border-[var(--card-border)] shadow-[0_0_60px_-10px_rgba(0,0,0,0.35)]",
                    "focus:outline-none",
                    className
                )}
                initial={{ x: "100%" }}
                animate={{ x: 0 }}
                exit={{ x: "100%" }}
                transition={SPRING_MOVE}
            >
                {children}
            </motion.div>
        </FocusReturnContent>
    </DialogPortal>
));
SheetContent.displayName = "SheetContent";

const DialogHeader = ({
    className,
    ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
    <div
        className={cn(
            "flex flex-col space-y-1.5 text-center sm:text-left mb-6",
            className
        )}
        {...props}
    />
);
DialogHeader.displayName = "DialogHeader";

const DialogFooter = ({
    className,
    ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
    <div
        className={cn(
            "flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2 mt-6 gap-2 pt-6 border-t border-[var(--card-border)]",
            className
        )}
        {...props}
    />
);
DialogFooter.displayName = "DialogFooter";

const DialogTitle = forwardRef<
    ElementRef<typeof DialogPrimitive.Title>,
    ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
    <DialogPrimitive.Title
        ref={ref}
        className={cn(
            "text-2xl font-bold leading-none tracking-tight text-foreground",
            className
        )}
        {...props}
    />
));
DialogTitle.displayName = DialogPrimitive.Title.displayName;

const DialogDescription = forwardRef<
    ElementRef<typeof DialogPrimitive.Description>,
    ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
    <DialogPrimitive.Description
        ref={ref}
        className={cn("text-sm text-muted", className)}
        {...props}
    />
));
DialogDescription.displayName = DialogPrimitive.Description.displayName;

export {
    Dialog,
    DialogCloseLabel,
    DialogPortal,
    DialogOverlay,
    DialogClose,
    DialogTrigger,
    DialogContent,
    DialogWindowContent,
    BottomSheetContent,
    BottomSheetGrip,
    SheetContent,
    DialogHeader,
    DialogFooter,
    DialogTitle,
    DialogDescription,
};

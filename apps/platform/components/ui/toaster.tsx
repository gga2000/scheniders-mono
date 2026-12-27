"use client";

import {
    Toast,
    ToastProvider,
    ToastTitle,
    ToastDescription,
    ToastAction,
    ToastViewport,
} from "@/components/ui/toast";
import { PhoneToast } from "@/components/ui/phone-toast";
import { useToast, dismissToast, updateToast, type ToastVariant } from "@/hooks/use-toast";
import { useErrorText } from "@/hooks/use-error-text";
import { useNoticePlace } from "@/hooks/use-notice-place";
import { useLanguage } from "@/hooks/use-language";
import { useIsMobile } from "@/hooks/use-mobile";
import { useGuideSetup } from "@/components/merchant-guide/guide-setup-store";
import { AnimatePresence } from "framer-motion";

export function Toaster() {
    const { toasts } = useToast();
    const { t } = useLanguage();
    const isMobile = useIsMobile();
    const errorText = useErrorText();
    const place = useNoticePlace(toasts.length > 0);
    const barHeight = useGuideSetup((s) => s.bottomInset);
    // Callers hand over whatever the server said; a failure is read here in the app's language.
    const shown = (variant: ToastVariant | undefined, text: string) =>
        variant === "error" || variant === "warning" ? errorText(text) : text;
    // dir="auto" per line: an Arabic toast keeps its full stop and numbers in
    // order, an English one stays LTR; text-left keeps the app's alignment.

    if (isMobile) {
        return (
            <ToastProvider swipeDirection="up" duration={5000}>
                <AnimatePresence>
                    {toasts.map((item, index) => (
                        <PhoneToast
                            key={item.id}
                            toast={item}
                            title={shown(item.variant, item.title)}
                            description={item.description && shown(item.variant, item.description)}
                            newest={index === 0}
                        />
                    ))}
                </AnimatePresence>
                <ToastViewport label={t("toast.regionLabel")} className="p-0 sm:left-0 sm:right-0 sm:top-0 sm:max-w-none" />
            </ToastProvider>
        );
    }

    return (
        <ToastProvider swipeDirection="right" duration={5000}>
            <AnimatePresence>
                {toasts.map((t, index) => (
                    <Toast
                        key={t.id}
                        index={index}
                        place={place}
                        variant={t.variant}
                        open={t.open}
                        duration={t.duration}
                        onClick={() => {
                            // Extend the toast timer by 5 seconds when clicked
                            updateToast(t.id, { duration: (t.duration || 5000) + 5000 });
                        }}
                        onOpenChange={(open) => {
                            if (!open) {
                                dismissToast(t.id);
                            }
                        }}
                    >
                        <div className="flex-1 w-full">
                            <ToastTitle className="flex items-center gap-2">
                                <span dir="auto" className="text-left">{shown(t.variant, t.title)}</span>
                                {t.count && t.count > 1 && (
                                    <span className="flex items-center justify-center rounded-full bg-zinc-200/80 dark:bg-zinc-800/80 px-1.5 py-0.5 text-[10px] font-bold text-zinc-600 dark:text-zinc-300">
                                        {t.count}
                                    </span>
                                )}
                            </ToastTitle>
                            {t.description && (
                                <ToastDescription dir="auto" className="text-left">{shown(t.variant, t.description)}</ToastDescription>
                            )}
                            {t.action && (
                                <ToastAction
                                    altText={t.action.label}
                                    onClick={t.action.onClick}
                                    isUndo={t.action.label.toLowerCase() === 'undo'}
                                >
                                    {t.action.label}
                                </ToastAction>
                            )}
                        </div>
                    </Toast>
                ))}
            </AnimatePresence>
            {/* Radix names this region "Notifications ({hotkey})", English with "F8", by default. */}
            <ToastViewport label={t("toast.regionLabel")} place={place} barHeight={barHeight} />
        </ToastProvider>
    );
}

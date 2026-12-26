"use client";

import { useState } from "react";
import { ClipboardPaste, Loader2 } from "lucide-react";
import { Popover, PopoverAnchor, PopoverContent } from "@scheniders/ui/popover";
import { cn } from "@/lib/utils";
import { FILL_BTN, FILL_DONE, FILL_IDLE, FILL_LABEL } from "./fill-button-look";
import type { CreateOrderModel } from "./use-create-order-model";

/** The copied text, or "" when nothing is copied or the browser does not let the page read it. */
async function copiedText(): Promise<string> {
    try {
        return (await navigator.clipboard.readText()).trim();
    } catch {
        // Refused or unsupported: the merchant pastes into the box instead.
        return "";
    }
}

/**
 * «الصق رسالة»: one press reads the customer's copied chat and fills the
 * order. With nothing copied, or a browser that keeps the copied text to
 * itself, a small box opens to paste into, and pasting there is enough.
 */
export function CreateOrderPasteButton({ m }: { m: CreateOrderModel }) {
    const { t, isReadingMessage, messageFilled, handlePastedOrder } = m;
    const [open, setOpen] = useState(false);
    const [typed, setTyped] = useState("");

    const read = (text: string) => {
        setOpen(false);
        setTyped("");
        void handlePastedOrder(text);
    };
    const press = async () => {
        const text = await copiedText();
        if (text) read(text);
        else setOpen(true);
    };

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverAnchor asChild>
                <button
                    type="button"
                    onClick={() => void press()}
                    disabled={isReadingMessage}
                    title={t("paste.order.title")}
                    data-testid="paste-order"
                    className={cn(FILL_BTN, isReadingMessage ? cn(FILL_IDLE, "cursor-wait") : messageFilled ? FILL_DONE : FILL_IDLE)}
                >
                    {isReadingMessage
                        ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                        : <span data-fill-origin="paste" className="flex shrink-0"><ClipboardPaste className="h-4 w-4" /></span>}
                    <span className={cn("truncate", FILL_LABEL)}>{t(isReadingMessage ? "paste.order.reading" : messageFilled ? "paste.order.again" : "paste.order.button")}</span>
                </button>
            </PopoverAnchor>
            <PopoverContent align="end" sideOffset={8} collisionPadding={16} className="w-[360px] max-w-[90vw] rounded-2xl border-(--card-border) bg-white p-4 shadow-xl dark:bg-gray-900">
                <label htmlFor="paste-order-box" className="block text-sm font-bold text-foreground"><bdi>{t("paste.order.boxTitle")}</bdi></label>
                <p className="mt-0.5 text-xs text-muted-foreground"><bdi>{t("paste.order.boxHint")}</bdi></p>
                <textarea
                    id="paste-order-box"
                    dir="auto"
                    rows={5}
                    value={typed}
                    onChange={(e) => setTyped(e.target.value)}
                    onPaste={(e) => {
                        const text = e.clipboardData.getData("text").trim();
                        if (!text || typed.trim()) return;
                        e.preventDefault();
                        read(text);
                    }}
                    className="mt-3 w-full resize-none rounded-xl border border-(--card-border) bg-transparent px-3 py-2 text-sm text-foreground"
                />
                <button
                    type="button"
                    disabled={!typed.trim()}
                    onClick={() => read(typed)}
                    className="mt-2 h-9 w-full rounded-xl bg-violet-600 text-[13px] font-bold text-white transition-colors hover:bg-violet-700 disabled:opacity-40"
                >
                    {t("paste.order.boxFill")}
                </button>
            </PopoverContent>
        </Popover>
    );
}

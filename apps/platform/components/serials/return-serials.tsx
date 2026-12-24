"use client";

import { useState } from "react";
import { Check, Hash, X } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cleanSerial, serialKey } from "@/lib/serials/serials";
import { cn } from "@/lib/utils";

/**
 * On the returns desk, under a product that went out with numbers: which
 * pieces the customer got, and a box to scan the one in hand. It answers "same
 * piece" or "not the piece we sent" and saves nothing: the desk decides.
 */
export function ReturnSerials({ serials }: { serials: readonly string[] }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [text, setText] = useState("");
    const [seen, setSeen] = useState<ReadonlySet<string>>(new Set());
    const [wrong, setWrong] = useState<string | null>(null);

    const check = () => {
        const serial = cleanSerial(text);
        setText("");
        if (!serial) return;
        const hit = serials.find((s) => serialKey(s) === serialKey(serial));
        setWrong(hit ? null : serial);
        if (hit) setSeen((prev) => new Set(prev).add(hit));
    };

    return (
        <div data-testid="return-serials" className="-mt-1 flex flex-wrap items-center gap-1.5 px-3 pb-0.5">
            {serials.map((serial) => (
                <span
                    key={serial}
                    data-seen={seen.has(serial)}
                    className={cn(
                        "inline-flex h-6 items-center gap-1 rounded-full px-2 font-mono text-xs font-semibold",
                        seen.has(serial) ? "bg-emerald-600 text-white" : "bg-[var(--background)] text-foreground",
                    )}
                >
                    {seen.has(serial) ? <Check className="h-3 w-3" aria-hidden /> : <Hash className="h-3 w-3 text-muted" aria-hidden />}
                    <bdi className="select-all">{serial}</bdi>
                </span>
            ))}
            <form
                onSubmit={(event) => {
                    event.preventDefault();
                    check();
                }}
            >
                <input
                    dir="auto"
                    value={text}
                    onChange={(event) => { setText(event.target.value); setWrong(null); }}
                    placeholder={t("serials.checkPlaceholder")}
                    aria-label={t("serials.checkPlaceholder")}
                    className="h-7 w-[190px] rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] px-2 text-xs text-foreground outline-none focus:border-[var(--foreground)]"
                />
            </form>
            {wrong !== null ? (
                <span role="alert" data-testid="return-serial-wrong" className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-1.5 py-0.5 text-[11px] font-bold text-white">
                    <X className="h-3 w-3" aria-hidden />
                    <bdi dir={dir}>{t("serials.checkWrong", { serial: wrong })}</bdi>
                </span>
            ) : (
                seen.size > 0 && <span dir={dir} role="status" className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">{t("serials.checkRight")}</span>
            )}
        </div>
    );
}

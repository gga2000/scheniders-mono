"use client";

import { ShieldX } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";

/**
 * Under a new password found in the leaked-password lists, in place of the
 * weak-password note: Supabase refuses these, so the owner hears it while
 * typing, with a one-tap way out where the form offers one: a new random
 * strong password (lib/leaked-password.ts), never the leaked one with
 * something added, which guessers try first (audit A-07, 29 Nov).
 */
export function LeakedPasswordNote({ fix, onUseFix }: { fix: string | null; onUseFix?: (password: string) => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <div
            role="alert"
            data-testid="leaked-password-note"
            className="rounded-xl border border-[#F2D2A0] bg-[#FFF4E5] px-3 py-2.5 text-[13px] leading-relaxed text-[#6B3D00]"
        >
            <p className="flex items-start gap-2">
                <ShieldX className="mt-0.5 h-4 w-4 shrink-0 text-[#C05621]" aria-hidden />
                <span dir={dir} className="text-left">{t(fix && onUseFix ? "password.leaked.useStrong" : "password.leaked.addWord")}</span>
            </p>
            {fix && onUseFix && (
                <button
                    type="button"
                    onClick={() => onUseFix(fix)}
                    data-testid="leaked-password-fix"
                    className="mt-2 ml-6 rounded-lg bg-[#1E1E1E] px-3 py-1.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-black"
                >
                    <bdi>{t("password.leaked.use", { password: fix })}</bdi>
                </button>
            )}
        </div>
    );
}

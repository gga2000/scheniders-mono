"use client";

import { Puzzle } from "lucide-react";
import { Switch } from "@scheniders/ui/switch";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { publicEnv } from "@/lib/env-public";
import type { LeftoverReply } from "@/lib/look-switch/contract";
import { storefrontAssetUrl } from "@/lib/storefront-url";
import { useSay } from "./use-say";

/** Parts of the shop that the new look has no place for: each stands at the
 *  end of its page, shown or hidden as the merchant likes. */
export function LeftoverList({ parts, onSwitch }: { parts: readonly LeftoverReply[]; onSwitch: (id: string, on: boolean) => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const say = useSay();
    return (
        <div>
            <p dir={dir} className="text-left font-semibold">{t("looks.left")}</p>
            <p dir={dir} className="mt-0.5 text-left text-[15px] text-(--looks-soft)">{t("looks.left.hint")}</p>
            <ul className="mt-3 grid grid-cols-1 gap-3">
                {parts.map((part) => (
                    <li key={part.id}>
                        <label className="flex cursor-pointer items-center gap-3">
                            {part.photo ? (
                                <ThumbImg src={storefrontAssetUrl(part.photo, publicEnv.NEXT_PUBLIC_STOREFRONT_ROOT_DOMAIN)} alt="" size={44} className="size-11 shrink-0 rounded-xl object-cover" />
                            ) : (
                                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-(--looks-sand)">
                                    <Puzzle className="size-5" aria-hidden="true" />
                                </span>
                            )}
                            <span className="min-w-0 flex-1">
                                <span className="block truncate font-medium"><bdi>{say(part.name_i18n)}</bdi></span>
                                {part.words && <span className="block truncate text-[15px] text-(--looks-soft)"><bdi>{say(part.words)}</bdi></span>}
                            </span>
                            <Switch checked={part.on} onCheckedChange={(on) => onSwitch(part.id, on)} />
                        </label>
                    </li>
                ))}
            </ul>
        </div>
    );
}

"use client";

import { PenLine } from "lucide-react";
import Image from "next/image";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/hooks/use-language";
import type { PhotoEditOffer } from "@/lib/product-photos/edits";
import { ANGLES, SCENES_TO_PICK, type PhotoLook } from "@/lib/product-photos/looks";
import { SEASON_LOOK, seasonOf, type SeasonNow } from "@/lib/product-photos/seasons";
import { FIRST_SHOP_LOOK, shopStyle } from "@/lib/product-photos/shop-look";
import { LookFilm, LookFilms } from "./look-film";
import { lookPicture } from "./look-picture";
import { PlacePicture } from "./place-picture";
import { SetExample } from "./set-example";

/** One look, or four photos at one go. */
export type ToMake = PhotoLook | "set";

const ALL_YEAR = SCENES_TO_PICK.filter((scene) => seasonOf(scene) === null);
const FILL = "h-full w-full object-cover";

interface MakeLooksProps {
    offer: PhotoEditOffer;
    season: SeasonNow | null;
    /** The product has a photo of another side: only then can its back be made. */
    hasSide: boolean;
    value: ToMake;
    onChange: (value: ToMake) => void;
}

/** All the looks a photo can get, each on an example with its price: the ones used most first. */
export function MakeLooks({ offer, season, hasSide, value, onChange }: MakeLooksProps) {
    const { t } = useLanguage();
    const { tenantId } = useAuth();
    const shown = offer.shopLook ?? FIRST_SHOP_LOOK;
    const looks = [...(season ? [SEASON_LOOK[season.season]] : []), ...ALL_YEAR, ...ANGLES.filter((angle) => angle !== "back" || hasSide)];
    const film = (what: ToMake) => ({ on: value === what, onPick: () => onChange(what) });
    return (
        <LookFilms label={t("photos.make.what")}>
            <LookFilm {...film("clean")} label={t("photos.make.clean")} name={t("photos.look.clean")} fee={offer.feeIqd}>
                <Image src={lookPicture("clean")} alt="" width={200} height={200} unoptimized className={FILL} />
            </LookFilm>
            <LookFilm {...film("auto")} label={t("photos.many.look")} name={t("photos.studio.yourLook")} fee={offer.lookFeeIqd}>
                <PlacePicture place={shown.place} words={shown.words} style={shopStyle(tenantId ?? "", shown.turn)} small className="rounded-none" />
            </LookFilm>
            <LookFilm {...film("set")} label={t("photos.make.set")} name={t("photos.studio.set")} fee={offer.setFeeIqd}>
                <SetExample />
            </LookFilm>
            <LookFilm {...film("words")} label={t("photos.shopLook.way.words")} name={t("photos.studio.write")} fee={offer.lookFeeIqd}>
                <span className="grid h-full place-items-center bg-[#1d1715] text-white">
                    <PenLine className="h-7 w-7" aria-hidden />
                </span>
            </LookFilm>
            {looks.map((look) => (
                <LookFilm key={look} {...film(look)} label={t(`photos.look.${look}`)} name={t(`photos.look.${look}`)} fee={offer.lookFeeIqd}>
                    <Image src={lookPicture(look)} alt="" width={200} height={200} unoptimized className={FILL} />
                </LookFilm>
            ))}
        </LookFilms>
    );
}

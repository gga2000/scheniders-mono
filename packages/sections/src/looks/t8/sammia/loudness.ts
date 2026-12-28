// How loud people want it, from silence to the whole street, and which of
// the shop's products is that loud. The merchant can pick each one himself.

import { resolveI18n, type I18nString } from "@scheniders/shared";
import type { SectionRenderContext } from "../../../_types";
import { slim, type SlimProduct } from "../../t3/shared";
import { findNamed, named, type Says } from "../find";

export const KINDS = ["quiet", "alone", "room", "crowd", "street"] as const;
export type LoudKind = (typeof KINDS)[number];

const OVER_EARS = named("سماعة راس", "سماعة كيمنك", "سماعة بلاي ستيشن", "سماعة بلايستيشن", "هيدفون", "هيدسيت", "هيد سيت", "headphone", "headset", "هێدفۆن");
const IN_EARS = named("سماعة اذن", "سماعة سلك", "سماعة رقبة", "ايربود", "اير بود", "هاند فري", "هاندفري", "airpod", "earpod", "earbud", "earphone", "buds", "tws", "neckband");
const NO_WIRE = named("سماعة بلوتوث", "سماعة لاسلكية", "سماعة وايرلس");
/** «سماعة» is said of all that sounds, up to the one at the door. */
const SOUND = named("سماعة");
const NOT_WORN = named("باب", "انتركم", "طبية", "داخلية", "قطعة");
const SOUNDBAR = named("ساوندبار", "ساوند بار", "soundbar", "sound bar");
const SPEAKER = named("سبيكر", "مكبر صوت", "ساوندبار", "ساوند بار", "سماعة كمبيوتر", "سماعة حاسبة", "speaker", "soundbar", "sound bar", "سپیکەر", "بڵندگۆ");
const PARTY = named("حفلة", "كبير", "party", "گەورە", "ئاهەنگ");
const FOR_CROWD = named("كاريوكي", "partybox", "boombox", "karaoke");
const CAR = named("سيارة", "car", "ئۆتۆمبێل");
const DEEP = named("ووفر", "سبوفر", "صبوفر", "امبلي", "امبليفاير", "مضخم صوت", "subwoofer", "woofer", "amplifier");
const NOISE_OUT = named("عزل", "نويز", "كانسل", "ضوضاء", "ضجيج", "noise", "anc", "nc", "ژاوەژاو");

/** «عازلة» of sound, not «عازلة للماء». */
const shutsOut: Says = (name) => NOISE_OUT(name) || /(?:^| )ب(?:ال)?عزل|عازل(?!ه? (?:لل|ال|ل)?(?:ما|ماي|مي|رطوبه)(?: |$))/.test(name);
/** Something for it and not it: a case, a cable, a stand. */
const isExtra: Says = (name) =>
  /^(?:كفر|حافظ|جراب|غطا|كيس|جنط|شاحن|كيبل|وصل|محول|تحويل|حامل|ستاند|قاعد|علاق|اسفنج|بطاري|لاصق)/.test(name) ||
  /^(?!.*(?: with |charging case)).*(?:^|[^a-z])(?:case|cover|pouch|cable|adapter|charger|stand|holder|mount|cushion|pad|tip)s?(?![a-z])/.test(name);
const isCrowd: Says = (name) => FOR_CROWD(name) || ((SPEAKER(name) || SOUND(name)) && PARTY(name));
const isStreet: Says = (name) => DEEP(name) || ((SPEAKER(name) || SOUND(name)) && CAR(name));

const only = (says: Says): Says => (name) => says(name) && !isExtra(name);

/** Worn on the ears, and its name says it shuts noise out. */
export const noiseCancelling = only((name) => shutsOut(name) && (SOUND(name) || OVER_EARS(name) || IN_EARS(name)));

/** What each loudness is looked for by, the surest first. */
const FINDS: Record<LoudKind, readonly Says[]> = {
  quiet: [noiseCancelling, only(OVER_EARS)],
  alone: [only(IN_EARS), only((name) => (NO_WIRE(name) || /^سماع/.test(name)) && !SPEAKER(name) && !isCrowd(name) && !isStreet(name) && !NOT_WORN(name))],
  room: [only((name) => SPEAKER(name) && !isCrowd(name) && !isStreet(name)), only(SOUNDBAR)],
  crowd: [only(isCrowd)],
  street: [only((name) => isStreet(name) && !SOUNDBAR(name)), only(isStreet)],
};

export interface Band {
  word: string;
  product: SlimProduct | null;
}

export function bandsOf(bands: readonly { kind: LoudKind; word_i18n: I18nString; product_ids: string[] }[], ctx: SectionRenderContext): Band[] {
  return bands.map((b) => {
    const [first] = findNamed(ctx, b.product_ids, ...FINDS[b.kind]);
    return { word: resolveI18n(b.word_i18n, ctx.runtime.locale), product: first ? slim(first) : null };
  });
}

import { goodKey, goodShort } from "./goods";
import type { Goods, Refusal } from "./schemas";
import type { T } from "./words";

/** Why the database said no, in the merchant's words. */
export function refusalText(refusal: Refusal, t: T, goods: Goods | undefined): string {
    if (refusal.reason !== "short") {
        const said: Record<Exclude<Refusal["reason"], "short">, string> = {
            changed: t("wholesale.no.changed"),
            left: t("wholesale.no.left"),
            returned: t("wholesale.no.returned"),
            gone: t("wholesale.no.gone"),
            moved: t("wholesale.no.moved"),
            not_clean: t("wholesale.no.not_clean"),
            counted: t("wholesale.no.counted"),
            newer: t("wholesale.no.newer"),
            answered: t("wholesale.no.answered"),
            nothing: t("wholesale.no.nothing"),
        };
        return said[refusal.reason];
    }
    const [first, ...rest] = refusal.items ?? [];
    const good = first && goods?.items.find((g) => goodKey(g) === goodKey(first));
    if (!first || !good) return t("wholesale.no.short");
    const said = t("wholesale.no.shortOf", { name: goodShort(good), count: first.free });
    return rest.length ? `${said} ${t("wholesale.no.shortMore", { count: rest.length })}` : said;
}

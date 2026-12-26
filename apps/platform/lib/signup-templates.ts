import { BUSINESS_TYPES, type BusinessTypeId } from "@/lib/business-types";
import { suitsShop, WALL_LOOKS, type WallLook } from "@/lib/look-shops/wall-looks";
import type { SignupTemplate, SignupTemplates } from "@/lib/signup-draft";

/** Three phones in front of the shop; the same three and three more line the street. */
const STREET_SHOPS = 6;
/** Four columns of four: more would be past the wall's edges, and each is a picture to download. */
const WALL_SHOPS = 16;
/** Fermi's first shop in two versions with one photo: side by side they look like a mistake. */
const TWIN = "scheniders_original";

const asTemplate = ({ id, ground, picture, long_picture }: WallLook): SignupTemplate => ({ id, ground, picture, long_picture });

/** The ones drawn for the trade, then the rest of their group, then one of every other group. */
function streetFor(trade: BusinessTypeId): SignupTemplate[] {
    const looks = WALL_LOOKS.filter((look) => look.id !== TWIN);
    const theirs = looks.filter((look) => suitsShop(look, [trade]));
    const group = looks.filter((look) => !theirs.includes(look) && look.group === theirs[0]?.group);
    const seen = new Set([...theirs, ...group].map((look) => look.group));
    const others = looks.filter((look) => !seen.has(look.group) && !!seen.add(look.group));
    return [...theirs, ...group, ...others].slice(0, STREET_SHOPS).map(asTemplate);
}

/**
 * The templates the film beside the sign-up questions shows. Picked on the
 * server, so the wall's list stays out of the browser.
 */
export function signupTemplates(): SignupTemplates {
    // One of every few along the wall's own order, so every kind of shop is seen.
    const every = WALL_LOOKS.length / WALL_SHOPS;
    return {
        byTrade: Object.fromEntries(BUSINESS_TYPES.map(({ id }) => [id, streetFor(id)])),
        wall: WALL_LOOKS.filter((_, i) => i === 0 || Math.floor(i / every) > Math.floor((i - 1) / every)).map(asTemplate),
        count: WALL_LOOKS.length,
    };
}

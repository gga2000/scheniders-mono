import { IRAQ_GOVERNORATE_PATHS, IRAQ_MAP_HEIGHT, IRAQ_MAP_WIDTH } from "@scheniders/shared/iraq-map-paths";

/** Room for the outline of the border. */
const EDGE = 3;
export const COUNTRY_VIEW = { width: IRAQ_MAP_WIDTH + 2 * EDGE, height: IRAQ_MAP_HEIGHT + 2 * EDGE, box: `${-EDGE} ${-EDGE} ${IRAQ_MAP_WIDTH + 2 * EDGE} ${IRAQ_MAP_HEIGHT + 2 * EDGE}` };

/** Fermi's night: paper, ink, gold, and the ground the country lies on. */
export const NIGHT = { ground: "#1d1715", paper: "#fffdf8", gold: "#ffd29a" } as const;

const NONE = "#2f2422";
const FEWEST = "#4d292d";
const MOST = "#d91f36";
/** How the land is coloured: without orders, with the fewest, with the most, and the borders between. */
export interface LandLook { none: string; fewest: string; most: string; border: string }
export const NIGHT_LAND: LandLook = { none: NONE, fewest: FEWEST, most: MOST, border: NIGHT.ground };
/** On Fermi's red the country is a darker red, and more orders are darker still. */
export const RED_LAND: LandLook = { none: "#b8192e", fewest: "#a0172a", most: "#4a0f1a", border: "#d91f36" };
const between = (share: number, { fewest, most }: LandLook) => `color-mix(in oklab, ${most} ${Math.round(share * 100)}%, ${fewest})`;

/**
 * The colour of a number of orders: none, then from wine for the fewest to red
 * for the most, so every order more shows. On a log scale, or Baghdad alone
 * would be red and the rest of the country one colour. Numbers close to each
 * other stay close in colour: the scale never starts above an eighth of the most.
 */
export function heatScale(counts: Iterable<number>, look: LandLook = NIGHT_LAND): (count: number) => string {
    const some = [...counts].filter((count) => count > 0);
    const most = Math.max(...some);
    const least = Math.min(...some, Math.max(1, most / 8));
    return (count) => (count <= 0 ? look.none : between(most > least ? Math.log(count / least) / Math.log(most / least) : 0.5, look));
}
export const HEAT_STEPS = [NONE, ...[0, 0.25, 0.5, 0.75, 1].map((share) => between(share, NIGHT_LAND))];

export const PLACES = new Map(IRAQ_GOVERNORATE_PATHS.map((place) => [place.code, place]));

/**
 * Baghdad has the most orders in most shops and the least land: as large as a
 * finger's nail here, too small for its number. It gets a round badge over it.
 */
export const BADGE_CODE = "BGD";
export const badgeRadius = (text: string): number => 15 + Math.max(0, text.length - 2) * 4.2;

/** Where a governorate's number stands on the screen, given the box the whole country is drawn in. */
export function spotOnScreen(code: string, country: DOMRect): { x: number; y: number } | null {
    const place = PLACES.get(code);
    if (!place) return null;
    return {
        x: country.left + ((place.labelX + EDGE) / COUNTRY_VIEW.width) * country.width,
        y: country.top + ((place.labelY + EDGE) / COUNTRY_VIEW.height) * country.height,
    };
}

// A new shop in one of these looks opens with the look's own shelves, the
// example products already standing in them: a shop of the look's trades, or
// of none in particular. A shop of another trade keeps its own shelves.

import { generalPack } from "../content-packs/general";
import { packShelves, type Shelves } from "../content-packs/shelves";
import type { ContentPack } from "../content-packs/types";

type Adapt = (pack: ContentPack) => ContentPack;

export const withShelves =
    (trades: ContentPack[], shelves: Shelves, adapt: Adapt): Adapt =>
    (pack) => ({
        ...adapt(pack),
        ...([generalPack, ...trades].some(({ id }) => id === pack.id) ? packShelves(shelves) : {}),
    });

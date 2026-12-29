// The product details each look has a place for on its own cards and pages, by
// look (template id). A shop that starts on a look gets them with it; one that
// changes to the look later is offered them on the product page, one tap each.
// That page loads this file on demand and must never load the templates.
// size-looks.test.ts reads the list back from them.

import { electronicsPack } from "./content-packs/electronics";
import type { PackAttribute } from "./content-packs/types";
import { LAPIS_DETAILS } from "./t1/details";
import { ENAMEL_DETAILS, LIVERY_DETAILS, NIGHTDESK_DETAILS, WORKSHOP_DETAILS } from "./t2/details";
import { eyewear, grooming, gym, pets, watches } from "./t5/trades";

export const LOOK_DETAILS: Record<string, PackAttribute[]> = {
    t1_lapis: LAPIS_DETAILS,
    // Lines its devices up by the electronics trade's own details.
    t2_volt: electronicsPack.attributes,
    t2_nightdesk: NIGHTDESK_DETAILS,
    t2_enamel: ENAMEL_DETAILS,
    t2_livery: LIVERY_DETAILS,
    t2_workshop: WORKSHOP_DETAILS,
    t5_lens: eyewear.attributes,
    t5_paw: pets.attributes,
    t5_iron: gym.attributes,
    t5_foam: grooming.attributes,
    t5_deech: watches.attributes,
    t5_ghatsa: watches.attributes,
    t5_misam: watches.attributes,
};

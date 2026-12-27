// Rows of a shop with one basket several people fill, and what each of their
// phones holds, for the tests of its page and its picture. Test-only.
import { createHash } from "node:crypto";
import type { GroupLine } from "@scheniders/shared/group-basket";
import { BASKET_ID, CODE, TENANT } from "./basket-rows";
import type { Row } from "./fake-supabase";

const secretOf = (person: number) => String(person).repeat(32);
/** The cookie on the phone of the n-th who came in. */
export const phoneOf = (person: number) => `${TENANT}.${CODE}.${secretOf(person)}`;

/** A product as the checkout reads it: on sale, and enough of it. */
export const onShelf = (id: string, over: Row = {}): Row => ({
  id, tenant_id: TENANT, name: "Envoy", display_name: "انفوي بلو", price: 30_000, website_price: null, image_url: `https://cdn/${id}.jpg`,
  status: "active", is_visible: true, is_archived: false, is_supply: false, box_slots: null, stock_quantity: 50, reserved_quantity: 0, storefront_stock: null, storefront_sold_out: false, ...over,
});

/** What one person added. */
export const piece = (product_id: string, quantity = 1, over: Partial<GroupLine> = {}): GroupLine => ({ product_id, variant_id: null, quantity, ...over });

/** The basket of whoever is first in `people`, with the pieces each of them added. */
export const groupRow = (people: readonly (readonly [name: string, ...pieces: GroupLine[]])[], over: Row = {}): Row => ({
  id: BASKET_ID, tenant_id: TENANT, code: CODE, owner_name: people[0][0], version: 7,
  expires_at: new Date(Date.now() + 60_000).toISOString(), order_id: null, ordered_at: null, ordered_by: null,
  group_basket_people: people.map(([name, ...items], n) => ({
    id: `person-${n}`, name, items, key_hash: createHash("sha256").update(secretOf(n)).digest("hex"), joined_at: new Date(n * 1000).toISOString(),
  })),
  ...over,
});

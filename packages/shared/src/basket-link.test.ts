import { describe, expect, it } from "vitest";
import {
  basketCodeSchema,
  basketIdOfKey,
  basketMark,
  basketMessage,
  basketOrderItems,
  basketOrderKey,
  basketPreview,
  basketSchema,
  checkBasket,
  makeBasketCode,
  namesLine,
  type Basket,
  type BasketLine,
  type BasketProduct,
  type BasketVariant,
} from "./basket-link";

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const line = (more: Partial<BasketLine> = {}): BasketLine => ({
  product_id: ID(1),
  variant_id: null,
  name: "انفوي",
  variant_name: null,
  price: 30_000,
  quantity: 1,
  follows_price: true,
  tracks_stock: true,
  open_box: false,
  note: null,
  unit: null,
  unit_step: null,
  image_url: null,
  tag_color: null,
  ...more,
});
const basket = (lines: BasketLine[], more: Partial<Basket> = {}): Basket => ({
  v: 1,
  lines,
  discount: 0,
  credit: 0,
  delivery_fee: 0,
  order: {
    customer_name: null,
    phone: null,
    secondary_phone: null,
    governorate_code: null,
    address_details: null,
    notes: null,
    internal_notes: null,
    source: "whatsapp",
    payment_status: "cod",
    delivery_slot: null,
    is_gift: false,
    prime_district: null,
    scheduled_date: null,
    is_test: false,
  },
  ...more,
});
const product = (more: Partial<BasketProduct> = {}): BasketProduct => ({
  id: ID(1),
  name: "عطر انفوي بلو الفاخر من باريس كورنر",
  display_name: "انفوي بلو",
  price: 30_000,
  image_url: "https://cdn/envoy.webp",
  is_archived: false,
  stock_quantity: 10,
  reserved_quantity: 0,
  open_box_quantity: 0,
  ...more,
});
const variant = (more: Partial<BasketVariant> = {}): BasketVariant => ({
  id: ID(9),
  product_id: ID(1),
  name: "100 مل",
  price: null,
  image_url: null,
  is_enabled: true,
  stock_quantity: 4,
  reserved_quantity: 0,
  open_box_quantity: 0,
  ...more,
});

describe("a basket opened again", () => {
  it("adds up the goods, the discount and the delivery", () => {
    const checked = checkBasket(basket([line({ quantity: 2 })], { discount: 5_000, delivery_fee: 5_000 }), [product()], []);
    expect(checked).toMatchObject({ goods: 60_000, discount: 5_000, delivery: 5_000, total: 60_000 });
    expect(checked.lines[0]).toMatchObject({ state: "ready", title: "انفوي بلو", image: "https://cdn/envoy.webp" });
  });

  it("follows the shop's price, and keeps one typed by hand", () => {
    const dearer = [product({ price: "35000" })];
    expect(checkBasket(basket([line()]), dearer, []).total).toBe(35_000);
    expect(checkBasket(basket([line({ price: 25_000, follows_price: false })]), dearer, []).total).toBe(25_000);
    // A size with its own price follows that one.
    const sized = line({ variant_id: ID(9) });
    expect(checkBasket(basket([sized]), dearer, [variant({ price: 40_000 })]).total).toBe(40_000);
    expect(checkBasket(basket([sized]), dearer, [variant()]).total).toBe(35_000);
  });

  it("leaves out what sold out since it was sent, and takes what is left", () => {
    const gone = checkBasket(basket([line({ quantity: 2 }), line({ product_id: ID(2), price: 8_000 })], { delivery_fee: 5_000 }), [
      product({ stock_quantity: 3, reserved_quantity: 3 }),
      product({ id: ID(2), price: 8_000 }),
    ], []);
    expect(gone.lines.map((l) => [l.state, l.quantity])).toEqual([["gone", 0], ["ready", 1]]);
    expect(gone.total).toBe(13_000);
    const fewer = checkBasket(basket([line({ quantity: 5 })]), [product({ stock_quantity: 2 })], []);
    expect(fewer.lines[0]).toMatchObject({ state: "fewer", quantity: 2 });
    expect(fewer.total).toBe(60_000);
  });

  it("does not count stock for a line the team sent without enough of it", () => {
    expect(checkBasket(basket([line({ tracks_stock: false })]), [product({ stock_quantity: 0 })], []).lines[0].state).toBe("ready");
  });

  it("shares what is left between two lines of one product, open boxes apart", () => {
    const lines = [line({ note: "هدية" }), line({ quantity: 2 }), line({ open_box: true })];
    const checked = checkBasket(basket(lines), [product({ stock_quantity: 2, open_box_quantity: 1 })], []);
    expect(checked.lines.map((l) => l.quantity)).toEqual([1, 1, 1]);
  });

  it("drops a product or a size that is no longer sold", () => {
    const state = (products: BasketProduct[], variants: BasketVariant[], more: Partial<BasketLine> = {}) =>
      checkBasket(basket([line(more)], { delivery_fee: 5_000 }), products, variants);
    expect(state([], []).lines[0]).toMatchObject({ state: "gone", title: "انفوي" });
    expect(state([product({ display_name: " " })], []).lines[0].title).toBe("عطر انفوي بلو الفاخر من باريس كورنر");
    expect(state([product({ is_archived: true })], []).total).toBe(0);
    expect(state([product()], [variant({ is_enabled: false })], { variant_id: ID(9) }).lines[0].state).toBe("gone");
    // Another product's size is not this line's.
    expect(state([product()], [variant({ product_id: ID(3) })], { variant_id: ID(9) }).lines[0].state).toBe("gone");
  });

  it("never lets the discount take more than the goods", () => {
    expect(checkBasket(basket([line()], { discount: 99_000, delivery_fee: 5_000 }), [product()], [])).toMatchObject({ discount: 30_000, total: 5_000 });
  });

  it("takes the customer's credit off last: no more than waits on the number now, and never the delivery", () => {
    const sent = basket([line()], { discount: 5_000, credit: 10_000, delivery_fee: 5_000 });
    expect(checkBasket(sent, [product()], [])).toMatchObject({ discount: 5_000, credit: 10_000, total: 20_000 });
    expect(checkBasket(sent, [product()], [], 3_000)).toMatchObject({ credit: 3_000, total: 27_000 });
    expect(checkBasket(sent, [product()], [], 50_000).credit).toBe(10_000);
    expect(checkBasket({ ...sent, discount: 28_000 }, [product()], [])).toMatchObject({ credit: 2_000, total: 5_000 });
  });

  it("makes the order's lines, the shop's own names on them", () => {
    const lines = [line({ note: "الأسود مو الأزرق", open_box: true, tag_color: "#22c55e" }), line({ product_id: ID(2), unit: "kg", unit_step: 0.25, quantity: 6 })];
    const checked = checkBasket(basket(lines), [product({ open_box_quantity: 1 }), product({ id: ID(2), image_url: null })], []);
    expect(basketOrderItems(checked)).toEqual([
      { product_id: ID(1), variant_id: null, name: "انفوي", variant_name: null, price: 30_000, quantity: 1, image_url: "https://cdn/envoy.webp", tag_color: "#22c55e", is_open_box: true, note: "الأسود مو الأزرق" },
      { product_id: ID(2), variant_id: null, name: "انفوي", variant_name: null, price: 30_000, quantity: 6, unit: "kg", unit_step: 0.25 },
    ]);
  });
});

describe("what the chat writes under the picture", () => {
  const two = [line(), line({ product_id: ID(2), price: 36_750 })];
  const products = [product(), product({ id: ID(2), display_name: "خير فيوجن", price: 36_750 })];

  it("tells the total, the products and a free delivery", () => {
    const checked = checkBasket(basket(two), products, []);
    expect(basketPreview(checked, "ar")).toEqual({ title: "سلتك جاهزة: 66,750 د.ع", line: "انفوي بلو وخير فيوجن، التوصيل مجاني" });
    expect(basketPreview(checked, "en").title).toBe("Your basket is ready: 66,750 IQD");
  });

  it("promises no free delivery that is charged, and names no amount to pay when it is paid", () => {
    const charged = basket(two, { delivery_fee: 5_000 });
    expect(basketPreview(checkBasket(charged, products, []), "ar")).toEqual({ title: "سلتك جاهزة: 71,750 د.ع", line: "انفوي بلو وخير فيوجن" });
    const paid = { ...charged, order: { ...charged.order, payment_status: "prepaid" as const } };
    expect(basketPreview(checkBasket(paid, products, []), "ar")).toEqual({ title: "سلتك جاهزة", line: "انفوي بلو وخير فيوجن، مدفوعة" });
  });

  it("names only what is left", () => {
    const checked = checkBasket(basket(two), [products[0], product({ id: ID(2), stock_quantity: 0 })], []);
    expect(basketPreview(checked, "ar").line).toBe("انفوي بلو، التوصيل مجاني");
  });

  it("asks for the address only when the team did not write it", () => {
    const empty = basket(two);
    const written = { ...empty, order: { ...empty.order, governorate_code: "BGD", address_details: "الكرادة، قرب ساحة الحرية" } };
    const url = "https://shop.example/b/abcdefgh23";
    expect(basketMessage("ready", empty, url, "ar")).toBe(`تدلل، هاي سلتك جاهزة. اكتب عنوانك واطلبها بضغطة:\n${url}`);
    expect(basketMessage("ready", written, url, "ar")).toBe(`تدلل، هاي سلتك جاهزة. شوفها واطلبها بضغطة:\n${url}`);
    expect(basketMessage("waiting", empty, url, "ar")).toBe(`سلتك بعدها بانتظارك. اكتب عنوانك واطلبها بضغطة:\n${url}`);
  });

  it("marks the basket anew when what is shown changes, and only then", () => {
    const mark = (now: BasketProduct[], more: Partial<Basket> = {}) => basketMark(checkBasket(basket(two, more), now, []));
    const sent = mark(products);
    expect(mark([product({ stock_quantity: 9 }), products[1]])).toBe(sent);
    const changed = [
      mark([product({ price: 31_000 }), products[1]]),
      mark([product({ stock_quantity: 0 }), products[1]]),
      mark([product({ image_url: "https://cdn/new.webp" }), products[1]]),
      mark(products, { discount: 1_000 }),
      mark(products, { credit: 1_000 }),
      mark(products, { delivery_fee: 5_000 }),
    ];
    expect(new Set([sent, ...changed]).size).toBe(7);
  });
});

describe("a basket's link", () => {
  it("has a secret of ten letters nobody misreads", () => {
    const codes = Array.from({ length: 200 }, makeBasketCode);
    expect(codes.every((code) => basketCodeSchema.safeParse(code).success)).toBe(true);
    expect(new Set(codes).size).toBe(200);
  });

  it("gives its order one key", () => {
    expect(basketIdOfKey(basketOrderKey(ID(5)))).toBe(ID(5));
    expect([ID(5), "basket:", "basket:x", `group:${ID(5)}`].map(basketIdOfKey)).toEqual([null, null, null, null]);
  });

  it("reads back what was stored, blanks as nothing", () => {
    const stored = basket([line()]);
    expect(basketSchema.parse(JSON.parse(JSON.stringify(stored)))).toEqual(stored);
    expect(basketSchema.parse({ ...stored, order: { ...stored.order, notes: "  " } }).order.notes).toBeNull();
    expect(basketSchema.safeParse({ ...stored, lines: [] }).success).toBe(false);
  });
});

describe("a few products by name", () => {
  it("joins them the way each language does", () => {
    expect(namesLine(["انفوي بلو", "خير فيوجن"], "ar")).toBe("انفوي بلو وخير فيوجن");
    expect(namesLine(["انفوي", "Envoy"], "ar")).toBe("انفوي و Envoy");
    expect(namesLine(["A", "B", "C"], "en")).toBe("A, B and C");
    expect(namesLine(["A", "B", "C", "D", "E"], "en")).toBe("A, B and 3 more");
    expect(namesLine(["أ", "ب", "ج", "د"], "ar")).toBe("أ، ب و2 غيرها");
    expect(namesLine(["أ"], "ar")).toBe("أ");
    expect(namesLine([], "ar")).toBe("");
  });
});

import type { Locator, Page } from "@playwright/test";
import { db, rows } from "./backend";
import { uniquePhone, type Product, type Shop } from "./shop";
import { expect, type } from "./test";

export interface OrderRow {
    id: string;
    order_id: string;
    status: string;
    /** The goods, after every discount. */
    price: number;
    delivery_fee: number;
    discount_amount: number | null;
    customer_name: string;
    phone: string;
    billing_phase: string | null;
    print_count: number | null;
    printed_at: string | null;
}
const COLUMNS = "id, order_id, status, price, delivery_fee, discount_amount, customer_name, phone, billing_phase, print_count, printed_at";

/** Where the shopper of these tests lives, in one box. */
export const HOME = "بغداد، المنصور، شارع 14 رمضان";

/** Fills the store's order form as a shopper in Baghdad does. */
export async function fillOrder(page: Page, phone: string): Promise<void> {
    await type(page.getByLabel("رقم الموبايل (يفضّل عليه واتساب)"), phone);
    await type(page.getByLabel("اسمك"), "علي حسن");
    await type(page.getByLabel("عنوانك"), HOME);
}

export const ordersOf = (shop: Shop): Promise<OrderRow[]> =>
    rows(db.from("orders").select(COLUMNS).eq("tenant_id", shop.id).order("created_at").returns<OrderRow[]>());

export async function orderById(id: string): Promise<OrderRow> {
    return rows(db.from("orders").select(COLUMNS).eq("id", id).single<OrderRow>());
}

/** An order the shop already has, entered by its owner. Sets the scene for what happens to it next. */
export async function haveOrder(shop: Shop, product: Product, { status = "confirmed", quantity = 1, customer = "زينب كريم" } = {}): Promise<OrderRow> {
    const made: { id: string } = await rows(
        shop.owner.api.rpc("create_order_atomic", {
            _order_data: {
                customer_name: customer, phone: uniquePhone(), city: "بغداد", governorate_code: "BGD", address_details: "الكرادة، شارع 62",
                items: [{ product_id: product.id, name: product.name, price: product.price, quantity }],
                price: product.price * quantity, delivery_fee: 5_000, status, source: "manual",
            },
            _tenant_id: shop.id,
        }),
    );
    return orderById(made.id);
}

/** Saved, not just painted: the row in the database is what the shop will be paid by. */
export async function expectStatus(id: string, status: string): Promise<void> {
    await expect.poll(async () => (await orderById(id)).status, { message: `order becomes ${status}` }).toBe(status);
}

export const cardOf = (page: Page, order: OrderRow): Locator => page.locator("div.group").filter({ hasText: order.order_id }).first();

/** Picks a status from the menu behind the status badge on the order's card. */
export async function setStatus(page: Page, order: OrderRow, from: string, to: string): Promise<void> {
    await cardOf(page, order).getByRole("button", { name: from, exact: true }).click();
    await page.getByRole("menuitem", { name: to, exact: true }).click();
}

export interface Stock {
    stock_quantity: number;
    reserved_quantity: number;
    open_box_quantity: number;
}
export const stockOf = (product: Product): Promise<Stock> =>
    rows(db.from("products").select("stock_quantity, reserved_quantity, open_box_quantity").eq("id", product.id).single<Stock>());

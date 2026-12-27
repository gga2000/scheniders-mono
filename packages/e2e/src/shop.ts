import type { SupabaseClient } from "@supabase/supabase-js";
import { PLATFORM_URL, clientFor, db, rows } from "./backend";
import { signIn, type Session } from "./session";

export const PASSWORD = "Fermi-e2e-2026!";
export const CONSOLE_OWNER = "owner@fermi.test";

export interface Person extends Session {
    email: string;
    /** The API as this person: every rule of the database applies. */
    api: SupabaseClient;
}

export interface Shop {
    id: string;
    slug: string;
    name: string;
    phone: string;
    owner: Person;
}

export interface Product {
    id: string;
    name: string;
    price: number;
    stock: number;
}

const started = Date.now().toString().slice(-7);
let made = 0;
/**
 * A number no other test of this run (or a run before it on the same backend) has used.
 * Always larger than the one before, so lists sorted by phone keep the order things were made in.
 */
function unique(): string {
    made += 1;
    return `${started}${process.env.TEST_PARALLEL_INDEX ?? "0"}${made.toString().padStart(3, "0")}`;
}

export const uniqueSlug = (): string => `shop-${unique()}`;
/** An Iraqi mobile number that belongs to nobody we know: 07 then nine digits. */
export function uniquePhone(): string {
    return `077${unique().slice(-8).padStart(8, "0")}`;
}
/** The sign-up door allows ten tries an hour from one address, so every shop comes from its own. */
export const uniqueAddress = (): string => `10.${unique().slice(-6).match(/../g)?.map(Number).join(".") ?? "0.0.1"}`;

export async function personFor(email: string): Promise<Person> {
    const session = await signIn(email, PASSWORD);
    return { ...session, email, api: clientFor(session.accessToken) };
}

/** A shop as the real sign-up leaves it: open, its owner's e-mail not confirmed yet. */
export async function signUp(name = "متجر الاختبار") {
    const slug = uniqueSlug();
    const email = `${slug}@fermi.test`;
    const phone = uniquePhone();
    const answer = await fetch(`${PLATFORM_URL}/api/auth/signup`, {
        method: "POST",
        // The door takes the form from its own page only.
        headers: { "content-type": "application/json", origin: PLATFORM_URL, "x-forwarded-for": uniqueAddress() },
        body: JSON.stringify({ email, password: PASSWORD, business_name: name, contact_phone: phone, business_types: ["perfume"], slug }),
    });
    const body: { tenant_id?: string; user_id?: string; error?: string; setup_errors?: string[] } = await answer.json();
    if (!answer.ok || !body.tenant_id || !body.user_id) throw new Error(`Sign-up refused (${answer.status}): ${body.error ?? "no reason"}`);
    // The door answers 201 for a half-made shop too (no wallet, say): stop here with the reason, not later without one.
    if (body.setup_errors) throw new Error(`Sign-up left a half-made shop: ${body.setup_errors.join("; ")}`);
    return { id: body.tenant_id, slug, name, phone, email, ownerId: body.user_id };
}

/** A shop made through the real sign-up, its e-mail confirmed, its first-run guide already finished. */
export async function openShop(name?: string): Promise<Shop> {
    const { id, slug, name: shopName, phone, email, ownerId } = await signUp(name);
    // Confirmed for good: without the mark, the line that asks for it stays off every page.
    const confirmed = await db.auth.admin.updateUserById(ownerId, { email_confirm: true, app_metadata: { email_unproven: null } });
    if (confirmed.error) throw confirmed.error;
    await finishGuide(id, ownerId);
    // Every test's first order is its shop's first ever; the card for it has its own test (goals.spec.ts).
    return { id, slug, name: shopName, phone, owner: { ...(await personFor(email)), sawFirstOrderOf: id } };
}

/** Someone who works for a shop, signed in. */
export async function hire(shop: Shop, role: "employee" | "viewer"): Promise<Person> {
    const email = `${uniqueSlug()}@fermi.test`;
    const made = await db.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
    if (made.error) throw made.error;
    const id = made.data.user.id;
    await rows(db.from("user_profiles").upsert({ id, email, display_name: "موظف", role, current_tenant_id: shop.id }).select("id"));
    await rows(db.from("tenant_members").insert({ tenant_id: shop.id, user_id: id, role, status: "active", joined_at: new Date().toISOString() }).select("id"));
    return { ...(await personFor(email)), sawFirstOrderOf: shop.id };
}

/** The guide covers the app until its owner is through it; these tests are about the app. */
async function finishGuide(tenantId: string, userId: string): Promise<void> {
    const at = new Date().toISOString();
    const chapters = ["first_order", "courier", "products", "money", "customers", "team", "till", "look", "prime", "staff", "find_product"];
    await rows(
        db
            .from("merchant_guide_progress")
            .upsert({
                tenant_id: tenantId,
                user_id: userId,
                answers: { channel: "online", staff: false, orders: "10_30" },
                foundation_done_at: at,
                done_seen_at: at,
                phases: { ...Object.fromEntries(chapters.map((chapter) => [chapter, { started_at: at, done_at: at }])), list_hidden_at: at },
            })
            .select("tenant_id"),
    );
}

/** A shop past its trial, on a paid month: from here every delivered order costs the wallet its fee. */
export async function openPaidShop(balance = 10_000): Promise<Shop> {
    const shop = await openShop();
    const owner = await consoleOwnerId();
    const converted: { success: boolean; error?: string } = await rows(
        db.rpc("admin_convert_trial", { _tenant_id: shop.id, _days: 30, _reason: "e2e: a paying shop", _admin_user_id: owner }),
    );
    if (!converted.success) throw new Error(`Shop not converted: ${converted.error}`);
    await topUp(shop.id, balance);
    return shop;
}

export async function consoleOwnerId(): Promise<string> {
    const owner: { user_id: string } = await rows(db.from("admin_users").select("user_id").eq("email", CONSOLE_OWNER).single());
    return owner.user_id;
}

export async function topUp(tenantId: string, amount: number): Promise<void> {
    const result: { success: boolean; error?: string } = await rows(
        db.rpc("admin_topup_wallet", {
            _tenant_id: tenantId, _amount: amount, _description: "e2e", _created_by: await consoleOwnerId(), _payment_method: "manual", _reference_id: `e2e:${unique()}`,
        }),
    );
    if (!result.success) throw new Error(`Top-up refused: ${result.error}`);
}

export async function balanceOf(tenantId: string): Promise<number> {
    const wallet: { balance_iqd: number } = await rows(db.from("wallet").select("balance_iqd").eq("tenant_id", tenantId).single());
    return Number(wallet.balance_iqd);
}

export async function addProduct(shop: Shop, { name = "عطر الاختبار", price = 25_000, stock = 10 } = {}): Promise<Product> {
    const product: { id: string } = await rows(
        db
            .from("products")
            .insert({ tenant_id: shop.id, name, price, stock_quantity: stock, status: "active", is_visible: true })
            .select("id")
            .single(),
    );
    return { id: product.id, name, price, stock };
}

interface StoreSettings {
    commerce?: { shipping?: object; [part: string]: unknown };
    [part: string]: unknown;
}

/** Changes the shop's published store settings, as publishing from the store editor does. */
export async function changeStore(shop: Shop, change: (saved: StoreSettings) => StoreSettings): Promise<void> {
    const saved: { store_config_v2: StoreSettings } = await rows(db.from("tenants").select("store_config_v2").eq("id", shop.id).single());
    await rows(db.from("tenants").update({ store_config_v2: change(saved.store_config_v2) }).eq("id", shop.id).select("id"));
}

/** One delivery fee for the whole country. */
export const setDeliveryFee = (shop: Shop, fee: number): Promise<void> =>
    changeStore(shop, (saved) => ({ ...saved, commerce: { ...saved.commerce, shipping: { default_rate: { fee_iqd: fee } } } }));

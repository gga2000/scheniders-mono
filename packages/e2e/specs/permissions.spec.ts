import { anonymous, db, rows } from "../lib/backend";
import { haveOrder, orderById } from "../lib/orders";
import { PASSWORD, addProduct, openShop, personFor, uniqueSlug, type Person, type Shop } from "../lib/shop";
import { expect, test } from "../lib/test";

async function hire(shop: Shop, role: "employee" | "viewer"): Promise<Person> {
    const email = `${uniqueSlug()}@fermi.test`;
    const made = await db.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
    if (made.error) throw made.error;
    const id = made.data.user.id;
    await rows(db.from("user_profiles").upsert({ id, email, display_name: "موظف", role, current_tenant_id: shop.id }).select("id"));
    await rows(db.from("tenant_members").insert({ tenant_id: shop.id, user_id: id, role, status: "active", joined_at: new Date().toISOString() }).select("id"));
    return personFor(email);
}

test("a viewer sees orders and can change nothing", async () => {
    const shop = await openShop();
    const product = await addProduct(shop);
    const order = await haveOrder(shop, product);
    const { api } = await hire(shop, "viewer");
    expect(await rows(api.from("orders").select("id").eq("id", order.id))).toHaveLength(1);
    await api.from("orders").update({ status: "cancelled" }).eq("id", order.id);
    await api.from("orders").delete().eq("id", order.id);
    await api.from("products").update({ price: 1 }).eq("id", product.id);
    expect((await orderById(order.id)).status).toBe("confirmed");
    expect(await rows(db.from("products").select("price").eq("id", product.id).single())).toEqual({ price: 25_000 });
});

test("an employee works on orders but cannot make themselves an admin or read the money", async () => {
    const shop = await openShop();
    const order = await haveOrder(shop, await addProduct(shop));
    const person = await hire(shop, "employee");
    const { error } = await person.api.from("orders").update({ status: "in_transit" }).eq("id", order.id);
    expect(error).toBeNull();
    expect((await orderById(order.id)).status).toBe("in_transit");

    await person.api.from("tenant_members").update({ role: "admin" }).eq("user_id", person.userId);
    await person.api.from("user_profiles").update({ role: "admin" }).eq("id", person.userId);
    expect(await rows(db.from("tenant_members").select("role").eq("user_id", person.userId).single())).toEqual({ role: "employee" });
    const wallet = await person.api.from("wallet").select("balance_iqd").eq("tenant_id", shop.id);
    expect(wallet.data ?? []).toHaveLength(0);
    const summary = await person.api.rpc("pay_billing_lock", { p_tenant_id: shop.id });
    expect(summary.error).not.toBeNull();
});

test("one shop can never see or touch another shop's data", async () => {
    const [mine, theirs] = await Promise.all([openShop("متجري"), openShop("متجرهم")]);
    const product = await addProduct(theirs);
    const order = await haveOrder(theirs, product);
    const { api } = mine.owner;
    for (const table of ["orders", "products", "customer_metadata", "wallet", "wallet_transactions", "tenant_members", "subscriptions", "print_batches", "order_events"]) {
        const seen = await api.from(table).select("*", { count: "exact", head: true }).eq("tenant_id", theirs.id);
        expect(seen.count ?? 0, `${table} of another shop`).toBe(0);
    }
    await api.from("orders").update({ status: "cancelled" }).eq("id", order.id);
    await api.from("products").update({ price: 1 }).eq("id", product.id);
    const planted = await api.from("orders").insert({ tenant_id: theirs.id, customer_name: "x", phone: "07700000000", price: 1, items: [] });
    expect(planted.error).not.toBeNull();
    const returned = await api.rpc("process_return", {
        _order_id: order.id, _tenant_id: theirs.id, _reason_label: "x", _changed_by_name: "x", _changed_by_avatar: null, _destinations: [],
    });
    expect(returned.error).not.toBeNull();
    expect((await orderById(order.id)).status).toBe("confirmed");
});

test("a stranger with no account reads nothing private", async () => {
    const shop = await openShop();
    await haveOrder(shop, await addProduct(shop));
    for (const table of ["orders", "customer_metadata", "wallet", "tenant_members", "user_profiles", "admin_users"]) {
        const seen = await anonymous().from(table).select("*").limit(5);
        expect(seen.data ?? [], `${table} for a stranger`).toHaveLength(0);
    }
});

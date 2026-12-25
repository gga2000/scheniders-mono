import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { extractOrderFromImage } from "@/lib/gemini-order-extractor";
import { spendGeminiCall } from "@/lib/gemini-budget";
import { giveBackScreenshotRead, takeScreenshotRead } from "@/lib/plan-allowance";
import { readNewTrialStore } from "@/lib/auth/new-trial-store";
import type { GeminiRefusalCode } from "@/lib/gemini-refusal";
import {
    sendMessage,
    editMessageText,
    answerCallbackQuery,
    downloadFile,
} from "@/lib/telegram";
import { createOrderForTenant } from "@/lib/order-service";
import { activeTenantRole } from "@/lib/auth/active-tenant-role";
import { memberHasPermission } from "@/lib/auth/member-has-permission";
import { PERMISSIONS } from "@/lib/permissions";
import { constantTimeEqual } from "@/lib/webhook-auth";
import type { CreateOrderInput, OrderItem } from "@/types/order";
import {
    matchProductReply,
    type CatalogProduct,
} from "@/lib/telegram-product-match";
import { notConfigured, withFailureReport } from "@/lib/job-monitor";
import { formatIqdNumber, SHOP_IDENTITY_COLUMNS, shopIdentityFromRow, type ShopIdentityRow } from "@scheniders/shared";
import { orderItemLabel } from "@/lib/orders/item-label";
import { normalizeIraqiPhone, phoneIssue, validatePhoneDetailed } from "@/lib/order-utils";
import { readPhoneMessage } from "@/lib/orders/read-phone-message";
import { ar } from "@/lib/i18n-ar";

export const runtime = "nodejs";
export const maxDuration = 60;

// ─── Telegram update shapes ──────────────────────────────────────────────────

interface TgUser {
    id: number;
    username?: string;
    first_name?: string;
}

interface TgChat {
    id: number;
}

interface TgPhotoSize {
    file_id: string;
    file_unique_id: string;
    width: number;
    height: number;
    file_size?: number;
}

interface TgMessage {
    message_id: number;
    from?: TgUser;
    chat: TgChat;
    text?: string;
    photo?: TgPhotoSize[];
    document?: { file_id: string; mime_type?: string };
    caption?: string;
}

interface TgCallbackQuery {
    id: string;
    from: TgUser;
    message?: TgMessage;
    data?: string;
}

interface TgUpdate {
    update_id: number;
    message?: TgMessage;
    callback_query?: TgCallbackQuery;
}

/**
 * The customer read off the photo, as the pending row keeps it. Read back
 * through this schema: a field an older row lacks is empty, never undefined.
 */
const EMPTY_CUSTOMER = { customer_name: "", phone: "", secondary_phone: "", city: "", address: "" };
const ExtractedCustomerSchema = z.object({
    customer_name: z.string().catch(""),
    phone: z.string().catch(""),
    secondary_phone: z.string().catch(""),
    city: z.string().catch(""),
    address: z.string().catch(""),
}).catch(EMPTY_CUSTOMER);
type ExtractedCustomer = z.infer<typeof ExtractedCustomerSchema>;

interface EmployeeLink {
    user_profile_id: string;
    tenant_id: string;
}

// ─── Entry point ─────────────────────────────────────────────────────────────

async function handlePost(req: NextRequest) {
    // Fails closed: without the secret anyone could post a fake update as a
    // linked employee and create orders in that employee's store.
    // A setup state, not a failed run: anyone can post here, so it is logged
    // once per instance and raises no Sentry report per call.
    const expected = process.env.TELEGRAM_WEBHOOK_SECRET;
    if (!expected) {
        return notConfigured("[telegram] TELEGRAM_WEBHOOK_SECRET is not set; refusing updates.", { error: "Endpoint is not configured." });
    }
    const got = req.headers.get("x-telegram-bot-api-secret-token") ?? "";
    if (!constantTimeEqual(got, expected)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    let update: TgUpdate;
    try {
        update = await req.json();
    } catch {
        return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }

    // Telegram retries any non-200 response. We always 200 — failures surface
    // in the chat (so the employee knows) and in server logs (so we know).
    try {
        if (update.callback_query) {
            await handleCallback(update.callback_query);
        } else if (update.message) {
            await handleMessage(update.message);
        }
    } catch (err) {
        console.error("[telegram] handler error", err);
    }

    return NextResponse.json({ ok: true });
}

// ─── Message router ──────────────────────────────────────────────────────────

async function handleMessage(msg: TgMessage) {
    const tgUser = msg.from;
    if (!tgUser) return;

    const text = (msg.text || "").trim();

    // Slash commands take precedence — they can cancel an in-flight pending order.
    if (text.startsWith("/start")) return handleStart(msg, text);
    if (text === "/whoami") return handleWhoami(msg);
    if (text === "/help") return sendMessage(msg.chat.id, helpText());
    if (text === "/cancel") return handleCancel(msg);

    // Auth check before anything else.
    const link = await getLink(tgUser.id);
    if (!link) {
        return sendMessage(
            msg.chat.id,
            "🔒 حسابك مو مربوط. اطلب من مدير المتجر كود ربط، وبعدها دز <code>/start الكود</code>."
        );
    }

    // Tenant membership and the user's profile must both still be active.
    // Suspended/removed employees and deactivated users (F-087) can't drive
    // orders into the tenant.
    const active = await getActiveMembership(link);
    if (!active) {
        return sendMessage(
            msg.chat.id,
            "🚫 حسابك معطّل بهذا المتجر. تواصل ويا مدير المتجر."
        );
    }

    // The bot only creates orders, so it needs the same orders.create the web
    // app checks: a demoted or revoked member keeps their link but not this.
    if (!(await canCreateOrders(link))) {
        return sendMessage(
            msg.chat.id,
            "🚫 صلاحيتك بهذا المتجر ما تسمح تسوّي طلبات. تواصل ويا مدير المتجر."
        );
    }

    // If there's an awaiting-product pending order for this user, any text
    // reply is interpreted as a product pick.
    const pending = await getActivePending(tgUser.id, link.tenant_id);
    if (pending && text) {
        return handleProductReply(msg, link, pending, text);
    }

    // Otherwise treat it as a new screenshot.
    const fileId = pickImageFileId(msg);
    if (!fileId) {
        return sendMessage(
            msg.chat.id,
            "دز صورة لمحادثة الزبون وآني أطلّع بيانات الطلب.\nاكتب /help للأوامر."
        );
    }

    await startNewOrderFromPhoto(msg, link, fileId);
}

// ─── Photo → Gemini → pending row ────────────────────────────────────────────

/** What the employee is told when the Gemini budget refuses a photo (lib/gemini-budget). */
const GEMINI_REFUSAL_TEXT: Record<GeminiRefusalCode, string> = {
    gemini_store_day: "ما كدرنا نقرا الصورة: متجرك خلّص قراءات الذكاء الاصطناعي لليوم. ترجع باجر، وهسه تكدر تسوّي الطلب من التطبيق.",
    gemini_platform_day: "ما كدرنا نقرا الصورة: قراءة الذكاء الاصطناعي واكفة لليوم. ترجع باجر، وهسه تكدر تسوّي الطلب من التطبيق.",
    gemini_budget_unreadable: "ما كدرنا نقرا الصورة هسه. جرّب مرة ثانية بعد دقيقة.",
};

/** Start's month of photo reads is used up (orders.screenshots, 10 a month). */
function photoMonthUsedText(used: number, limit: number): string {
    return `خلصت قراءات الصور لهالشهر (${used} من ${limit}). باقة الفريق تقرا الصور بلا حد، وهسه تكدر تسوّي الطلب من التطبيق.`;
}

async function startNewOrderFromPhoto(
    msg: TgMessage,
    link: EmployeeLink,
    fileId: string
) {
    const working = await sendMessage(msg.chat.id, "🔍 دا نقرا الصورة…");

    let buffer: Buffer;
    let mimeType: string;
    try {
        const dl = await downloadFile(fileId);
        buffer = dl.buffer;
        mimeType = dl.mimeType;
    } catch (err) {
        // The detail stays in the server log (audit N-05): the chat gets a fixed line.
        console.error("[telegram] could not download the photo:", err);
        return editMessageText(msg.chat.id, working.message_id, `❌ ${arabic("telegram.bot.downloadFailed")}`);
    }

    // A paid read: counted in the store's share (the smaller trial share for
    // a store on trial in its first day) and the platform's day. A store
    // whose age cannot be read is refused, never given the full share.
    const store = await readNewTrialStore(link.tenant_id);
    if (!store.ok) {
        console.error(`[telegram] store age check unavailable: ${store.error}`);
        return editMessageText(msg.chat.id, working.message_id, GEMINI_REFUSAL_TEXT.gemini_budget_unreadable);
    }
    // Start reads 10 chat photos a month (orders.screenshots), counted before
    // Google is asked and given back when no read comes of it.
    const db = createSupabaseServiceClient();
    const allowance = await takeScreenshotRead(db, link.tenant_id);
    if (!allowance.ok) {
        if ("error" in allowance) {
            console.error(`[telegram] photo reads could not be counted: ${allowance.error}`);
            return editMessageText(msg.chat.id, working.message_id, GEMINI_REFUSAL_TEXT.gemini_budget_unreadable);
        }
        return editMessageText(msg.chat.id, working.message_id, photoMonthUsedText(allowance.used, allowance.limit));
    }
    const spend = await spendGeminiCall(link.tenant_id, { newTrial: store.newTrial });
    if (!spend.ok) {
        await giveBackScreenshotRead(db, link.tenant_id, allowance.month);
        return editMessageText(msg.chat.id, working.message_id, GEMINI_REFUSAL_TEXT[spend.code]);
    }

    let extracted: ExtractedCustomer;
    try {
        // The bot asks for the product itself (renderCustomerAndPicker), so
        // only the customer is kept from the read.
        const read = await extractOrderFromImage(spend.ticket, buffer, mimeType);
        extracted = {
            customer_name: read.customer_name,
            phone: read.phone,
            secondary_phone: read.secondary_phone,
            city: read.city,
            address: read.address,
        };
    } catch (err) {
        // Google's error names the models and the key's state: logged, never sent (audit N-05, C-07).
        console.error("[telegram] Gemini could not read the photo:", err);
        await giveBackScreenshotRead(db, link.tenant_id, allowance.month);
        return editMessageText(msg.chat.id, working.message_id, `❌ ${arabic("telegram.bot.readFailed")}`);
    }

    const products = await loadProducts(link.tenant_id);
    if (products.length === 0) {
        return editMessageText(
            msg.chat.id,
            working.message_id,
            "❌ ماكو منتجات متوفرة بالمتجر هسه."
        );
    }

    const supabase = createSupabaseServiceClient();

    // At most one in-flight pending per Telegram user. Older ones get cancelled
    // when a new screenshot arrives.
    await supabase
        .from("telegram_pending_orders")
        .update({
            cancelled_at: new Date().toISOString(),
            state: "cancelled",
        })
        .eq("telegram_user_id", msg.from!.id)
        .eq("state", "awaiting_product");

    const { error: insertErr } = await supabase
        .from("telegram_pending_orders")
        .insert({
            tenant_id: link.tenant_id,
            telegram_user_id: msg.from!.id,
            chat_id: msg.chat.id,
            message_id: working.message_id,
            user_profile_id: link.user_profile_id,
            extracted,
            state: "awaiting_product",
        });
    if (insertErr) {
        console.error(`[telegram] could not save the photo's read: ${insertErr.message}`);
        return editMessageText(msg.chat.id, working.message_id, `❌ ${arabic("telegram.bot.saveFailed")}`);
    }

    await editMessageText(
        msg.chat.id,
        working.message_id,
        renderCustomerAndPicker(extracted, products)
    );
}

// ─── Product pick → order create ─────────────────────────────────────────────

async function handleProductReply(
    msg: TgMessage,
    link: EmployeeLink,
    pending: PendingRow,
    reply: string
) {
    const products = await loadProducts(link.tenant_id);
    const extracted = ExtractedCustomerSchema.parse(pending.extracted);

    // A reply that is an Iraqi mobile is the customer's number: it replaces
    // the one read (a digit the reader dropped, or no number in the photo).
    const typedPhone = normalizeIraqiPhone(reply);
    if (validatePhoneDetailed(typedPhone).isValid) {
        return saveCustomerPhone(msg, link, pending, { ...extracted, phone: typedPhone }, products);
    }

    // Like New Order, no delivery order without a mobile the courier can
    // call: the employee sends the right number first, then the product.
    const phoneProblem = customerPhoneProblem(extracted.phone);
    if (phoneProblem) {
        return sendMessage(msg.chat.id, `⚠️ ${escapeHtml(phoneProblem)}\n${arabic("telegram.bot.phoneSend", { example: PHONE_EXAMPLE })}`);
    }

    const match = matchProductReply(reply, products);

    if (!match) {
        return sendMessage(
            msg.chat.id,
            `❓ ما كدرت أطابق "<code>${escapeHtml(reply)}</code>" ويا أي منتج. ` +
                `جاوب برقم المنتج من القائمة (مثلاً <code>3</code>) أو جزء من اسمه. ` +
                `دز /cancel حتى تلغي.`
        );
    }

    const item: OrderItem = {
        name: match.product.product_name,
        quantity: match.quantity,
        price: match.product.price,
        product_id: match.product.id,
        variant_id: match.product.variant_id ?? undefined,
        variant_name: match.product.variant_name ?? undefined,
        is_ai_extracted: true,
    };

    const orderInput: CreateOrderInput = {
        order_id: "",
        customer_name: extracted.customer_name || "",
        // A mobile by now (customerPhoneProblem above), stored as New Order stores it.
        phone: normalizeIraqiPhone(extracted.phone),
        secondary_phone: normalizeIraqiPhone(extracted.secondary_phone) || undefined,
        city: extracted.city || undefined,
        address_details: extracted.address || undefined,
        items: [item],
        price: match.product.price * match.quantity,
        status: "confirmed",
        priority: "normal",
        payment_status: "cod",
        is_return: false,
        is_replacement: false,
        is_archived: false,
        source: "telegram",
        entered_by: link.user_profile_id,
        // One photo is one order: a reply Telegram delivers twice, or a request
        // that could not be closed below, gets the order already made.
        idempotency_key: `telegram:${pending.id}`,
    };

    const result = await createOrderForTenant(orderInput, link.tenant_id);
    if (!result.success || !result.data) {
        // result.error can be a database message: logged, never sent (audit
        // N-05). A store its plan stops hears so; anything else is a failure.
        if (result.limitCode) {
            console.warn(`[telegram] the store cannot take the order: ${result.limitCode}`);
            return sendMessage(msg.chat.id, `❌ ${arabic("telegram.bot.orderLimit")}`);
        }
        console.error(`[telegram] could not create the order: ${result.error ?? "no detail"}`);
        return sendMessage(msg.chat.id, `❌ ${arabic("telegram.bot.orderFailed")}`);
    }

    const supabase = createSupabaseServiceClient();
    const { error: closeError } = await supabase
        .from("telegram_pending_orders")
        .update({
            confirmed_at: new Date().toISOString(),
            confirmed_order_id: result.data.id,
            state: "completed",
        })
        .eq("id", pending.id);
    if (closeError) console.error("[telegram] the order was made, its request stayed open:", closeError.message);

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || "";
    const linkLine = siteUrl ? `\n${siteUrl}/orders/${result.data.id}` : "";

    return sendMessage(
        msg.chat.id,
        `✅ <b>الطلب ${result.data.order_id} انأكد.</b>\n` +
            `${escapeHtml(match.product.name)} ×${match.quantity} — <b>${formatIqdNumber(orderInput.price)} IQD</b>${linkLine}\n\n` +
            `دز صورة جديدة حتى تبدي طلب ثاني.`
    );
}

/** Keeps the number the employee sent on the order being made, and shows the summary again. */
async function saveCustomerPhone(
    msg: TgMessage,
    link: EmployeeLink,
    pending: PendingRow,
    extracted: ExtractedCustomer,
    products: CatalogProduct[]
) {
    const supabase = createSupabaseServiceClient();
    const { error } = await supabase
        .from("telegram_pending_orders")
        .update({ extracted })
        .eq("id", pending.id)
        .eq("tenant_id", link.tenant_id);
    if (error) {
        console.error("[telegram] could not save the customer's phone", error);
        return sendMessage(msg.chat.id, `❌ ${arabic("telegram.bot.phoneSaveFailed")}`);
    }
    return sendMessage(
        msg.chat.id,
        `✅ ${arabic("telegram.bot.phoneSaved")}\n\n${renderCustomerAndPicker(extracted, products)}`
    );
}

// ─── Slash commands ──────────────────────────────────────────────────────────

async function handleCancel(msg: TgMessage) {
    if (!msg.from) return;
    const supabase = createSupabaseServiceClient();
    const { data } = await supabase
        .from("telegram_pending_orders")
        .update({
            cancelled_at: new Date().toISOString(),
            state: "cancelled",
        })
        .eq("telegram_user_id", msg.from.id)
        .eq("state", "awaiting_product")
        .select("id");
    const n = data?.length || 0;
    return sendMessage(
        msg.chat.id,
        n > 0
            ? "❌ انلغى. دز صورة ثانية حتى تبدي طلب جديد."
            : "ماكو طلب دا يتحضّر."
    );
}

async function handleStart(msg: TgMessage, text: string) {
    const tgUser = msg.from!;
    const parts = text.split(/\s+/);
    const code = parts[1]?.trim();

    if (!code) {
        return sendMessage(
            msg.chat.id,
            "👋 هلا. حتى تربط حسابك بتليكرام، اطلب من مدير المتجر كود ربط وبعدين دز:\n\n<code>/start الكود</code>"
        );
    }

    const supabase = createSupabaseServiceClient();
    const { data: codeRow, error: codeErr } = await supabase
        .from("telegram_link_codes")
        .select("code, tenant_id, user_profile_id, expires_at, used_at")
        .eq("code", code.toUpperCase())
        .maybeSingle();

    if (codeErr || !codeRow) {
        return sendMessage(msg.chat.id, "❌ هذا الكود مو صحيح. تأكد منه أو اطلب كود جديد من مدير المتجر.");
    }
    if (codeRow.used_at) {
        return sendMessage(msg.chat.id, "❌ هذا الكود انستعمل من قبل. اطلب كود جديد من مدير المتجر.");
    }
    if (new Date(codeRow.expires_at).getTime() < Date.now()) {
        return sendMessage(msg.chat.id, "❌ الكود انتهى. اطلب كود جديد من مدير المتجر.");
    }

    // Defence in depth: the employee may have been removed from the tenant, or
    // deactivated (F-087), between when the code was issued and when the bot is
    // used.
    const active = await getActiveMembership({
        tenant_id: codeRow.tenant_id,
        user_profile_id: codeRow.user_profile_id,
    });
    if (!active) {
        return sendMessage(msg.chat.id, "❌ حسابك ما بقى فعّال بهذا المتجر. تواصل ويا مدير المتجر.");
    }

    const { error: linkErr } = await supabase
        .from("telegram_employee_link")
        .upsert({
            telegram_user_id: tgUser.id,
            tenant_id: codeRow.tenant_id,
            user_profile_id: codeRow.user_profile_id,
            telegram_username: tgUser.username || null,
            linked_at: new Date().toISOString(),
        });
    if (linkErr) {
        console.error(`[telegram] could not link the employee: ${linkErr.message}`);
        return sendMessage(msg.chat.id, `❌ ${arabic("telegram.bot.linkFailed")}`);
    }

    await supabase
        .from("telegram_link_codes")
        .update({ used_at: new Date().toISOString(), used_by_tg_id: tgUser.id })
        .eq("code", codeRow.code);

    return sendMessage(
        msg.chat.id,
        "✅ انربط! دز صورة لمحادثة الزبون وآني أحوّلها لطلب."
    );
}

async function handleWhoami(msg: TgMessage) {
    const link = await getLink(msg.from!.id);
    if (!link) {
        return sendMessage(
            msg.chat.id,
            "حسابك مو مربوط. دز <code>/start الكود</code>."
        );
    }
    const supabase = createSupabaseServiceClient();
    const [{ data: profile }, { data: tenant }] = await Promise.all([
        supabase
            .from("user_profiles")
            .select("display_name, role")
            .eq("id", link.user_profile_id)
            .maybeSingle(),
        supabase
            .from("tenants")
            .select(SHOP_IDENTITY_COLUMNS)
            .eq("id", link.tenant_id)
            .maybeSingle(),
    ]);
    // The store as its storefront names it (packages/shared shop-identity).
    // Both names are the merchant's own text inside Telegram HTML.
    const storeName = shopIdentityFromRow(tenant as ShopIdentityRow | null).name;
    return sendMessage(
        msg.chat.id,
        `مربوط باسم <b>${escapeHtml(profile?.display_name || link.user_profile_id)}</b> ` +
            `(${profile?.role || "?"}) بمتجر <b>${escapeHtml(storeName || link.tenant_id)}</b>.`
    );
}

// Forward-compat: original used inline Confirm/Cancel buttons; current flow
// is text-driven. We still ack callbacks so the spinner clears.
async function handleCallback(cb: TgCallbackQuery) {
    await answerCallbackQuery(cb.id);
}

// ─── DB helpers (service role) ───────────────────────────────────────────────

interface PendingRow {
    id: number;
    telegram_user_id: number;
    chat_id: number;
    message_id: number;
    user_profile_id: string;
    tenant_id: string;
    extracted: unknown;
    state: string;
}

async function getActivePending(
    telegramUserId: number,
    tenantId: string
): Promise<PendingRow | null> {
    const supabase = createSupabaseServiceClient();
    const { data } = await supabase
        .from("telegram_pending_orders")
        .select(
            "id, telegram_user_id, chat_id, message_id, user_profile_id, tenant_id, extracted, state"
        )
        .eq("telegram_user_id", telegramUserId)
        .eq("tenant_id", tenantId)
        .eq("state", "awaiting_product")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
    return (data as PendingRow | null) || null;
}

async function getLink(telegramUserId: number): Promise<EmployeeLink | null> {
    const supabase = createSupabaseServiceClient();
    const { data } = await supabase
        .from("telegram_employee_link")
        .select("user_profile_id, tenant_id")
        .eq("telegram_user_id", telegramUserId)
        .maybeSingle();
    return (data as EmployeeLink | null) || null;
}

/**
 * True only when the linked user is an active member of the tenant AND their
 * profile is active (activeTenantRole: the database's get_user_tenant_ids
 * rule). A missing membership or profile, or a failed read, refuses.
 */
async function getActiveMembership(link: EmployeeLink): Promise<boolean> {
    return (await activeTenantRole(link.user_profile_id, link.tenant_id)) !== null;
}

/** orders.create for the linked member, with the store's per-user overrides. */
async function canCreateOrders(link: EmployeeLink): Promise<boolean> {
    const role = await activeTenantRole(link.user_profile_id, link.tenant_id);
    if (role === null) return false;
    return memberHasPermission({ userId: link.user_profile_id, tenantId: link.tenant_id, role }, PERMISSIONS.CREATE_ORDERS);
}

/**
 * The store's products, one line per size or colour for a product sold in
 * sizes, so the number the employee replies with names the exact size.
 */
async function loadProducts(tenantId: string): Promise<CatalogProduct[]> {
    const supabase = createSupabaseServiceClient();
    const { data, error } = await supabase
        .from("products")
        .select("id, name, price")
        .eq("tenant_id", tenantId)
        .eq("is_archived", false)
        .or("is_supply.is.null,is_supply.eq.false")
        .order("name");
    if (error || !data) return [];

    const variantsByProduct = new Map<string, { id: string; name: string; price: number | null }[]>();
    if (data.length > 0) {
        const { data: variants, error: variantError } = await supabase
            .from("product_variants")
            .select("id, product_id, name, price")
            .eq("tenant_id", tenantId)
            .in("product_id", data.map((p) => p.id))
            .or("is_enabled.is.null,is_enabled.eq.true")
            .order("display_order", { ascending: true, nullsFirst: false });
        // Without the sizes the employee would pick a product with no size and
        // the courier would get a parcel nobody can pack, so no list at all.
        if (variantError) return [];
        for (const v of variants ?? []) {
            const list = variantsByProduct.get(v.product_id) ?? [];
            list.push({ id: v.id, name: v.name.trim(), price: v.price });
            variantsByProduct.set(v.product_id, list);
        }
    }

    return data.flatMap((p): CatalogProduct[] => {
        const productPrice = Number(p.price) || 0;
        const variants = variantsByProduct.get(p.id) ?? [];
        if (variants.length === 0) {
            return [{ id: p.id, name: p.name, price: productPrice, product_name: p.name, variant_id: null, variant_name: null }];
        }
        return variants.map((v) => ({
            id: p.id,
            name: orderItemLabel({ name: p.name, variant_name: v.name }),
            price: v.price ?? productPrice,
            product_name: p.name,
            variant_id: v.id,
            variant_name: v.name || null,
        }));
    });
}

// ─── Misc helpers ────────────────────────────────────────────────────────────

function pickImageFileId(msg: TgMessage): string | null {
    if (msg.photo && msg.photo.length > 0) {
        const largest = [...msg.photo].sort(
            (a, b) => b.width * b.height - a.width * a.height
        )[0];
        return largest.file_id;
    }
    if (msg.document && msg.document.mime_type?.startsWith("image/")) {
        return msg.document.file_id;
    }
    return null;
}

/**
 * The bot speaks Arabic. Lines the app also shows (what is wrong with a
 * phone) come from its Arabic dictionary, with the plural form for a numeric
 * `count` (.one, .two, .few) picked the way the app's language provider
 * picks it, and `{name}` blanks filled.
 */
const ARABIC_PLURAL = new Intl.PluralRules("ar");
function arabic(key: string, vars?: Record<string, string | number>): string {
    const count = vars?.count;
    const form = typeof count !== "number" ? "other" : count === 0 ? "zero" : ARABIC_PLURAL.select(count);
    const line = (form === "other" ? undefined : ar[`${key}.${form}`]) ?? ar[key] ?? key;
    return line.replace(/\{(\w+)\}/g, (blank, name: string) => {
        const value = vars?.[name];
        return value === undefined ? blank : String(value);
    });
}

/** A mobile the employee can copy the shape of. */
const PHONE_EXAMPLE = "<code>07701234567</code>";

/**
 * What is wrong with the customer's phone for an order, in the words New
 * Order shows under its phone; null when it is an Iraqi mobile. The bot makes
 * delivery orders, so like New Order it needs one: no number counts too.
 */
function customerPhoneProblem(phone: string): string | null {
    const normalized = normalizeIraqiPhone(phone);
    if (!normalized) return arabic("telegram.bot.phoneMissing");
    return readPhoneMessage(arabic, normalized, phoneIssue(normalized));
}

/**
 * What is wrong with the second number, in the same words; null when there is
 * none or it is a mobile. As on New Order and bulk upload, it is said but
 * does not hold the order.
 */
function secondPhoneProblem(phone: string): string | null {
    const normalized = normalizeIraqiPhone(phone);
    return normalized ? readPhoneMessage(arabic, normalized, phoneIssue(normalized)) : null;
}

function escapeHtml(s: string): string {
    return s.replace(/[&<>"']/g, (c) =>
        ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!)
    );
}

function renderCustomerAndPicker(
    e: ExtractedCustomer,
    products: CatalogProduct[]
): string {
    const row = (label: string, val: string) =>
        `<b>${label}:</b> ${escapeHtml(val) || "—"}`;
    const list = products
        .map((p, i) => `${i + 1}. ${escapeHtml(p.name)} — <b>${formatIqdNumber(p.price)} IQD</b>`)
        .join("\n");
    // A number that is not an Iraqi mobile is shown with what is wrong with
    // it, never as if it were right: the order waits for the right customer
    // phone, and a wrong second number is said under it.
    const phoneProblem = customerPhoneProblem(e.phone);
    const secondProblem = secondPhoneProblem(e.secondary_phone);
    return [
        "📋 <b>بيانات الزبون</b>",
        row("الاسم", e.customer_name),
        row("الموبايل", e.phone),
        ...(phoneProblem ? [`⚠️ ${escapeHtml(phoneProblem)}`] : []),
        row("موبايل ثاني", e.secondary_phone),
        ...(secondProblem ? [`⚠️ ${escapeHtml(secondProblem)}`] : []),
        row("المحافظة", e.city),
        row("العنوان", e.address),
        "",
        ...(phoneProblem ? [arabic("telegram.bot.phoneSend", { example: PHONE_EXAMPLE }), ""] : []),
        "🛒 <b>اختار المنتج</b> (جاوب برقم، مثل <code>3</code>، أو اسم المنتج. للكميات: <code>3 x 2</code>)",
        "",
        list,
        "",
        "دز /cancel حتى تلغي.",
    ].join("\n");
}

function helpText(): string {
    return [
        "📸 دز صورة لمحادثة الزبون وآني أحوّلها لطلب.",
        "",
        "<b>الأوامر</b>",
        "<code>/start الكود</code> — ربط حسابك بتليكرام",
        "<code>/whoami</code> — تعرف يا حساب مربوط",
        "<code>/cancel</code> — تلغي الطلب الحالي",
        "<code>/help</code> — هاي الرسالة",
        "",
        "<b>بعد ما تدز الصورة</b>، جاوب برقم المنتج (مثلاً <code>3</code>)، أو اسم المنتج، أو <code>3 x 2</code> للكميات.",
    ].join("\n");
}

export const POST = withFailureReport("webhook-telegram", handlePost);

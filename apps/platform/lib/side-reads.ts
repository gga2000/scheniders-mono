import type { SupabaseClient } from "@supabase/supabase-js";
import { AUTO_SEND_SETTINGS_KEY, parseAutoSendSettings, type AutoSendSettings } from "@/lib/auto-send-settings";
import type { BlacklistEntry } from "@/hooks/use-order-auxiliary";
import { LOCK_PHASES, lockOrdersSince } from "@/lib/billing/lock-orders";
import { FEED_PAGE_SIZE } from "@/lib/notification-feed-sections";
import { baghdadDayKey } from "@/lib/order-window";
import { chargesDeliveryNormally, DELIVERY_HABIT_SAMPLE } from "@/lib/orders/delivery-note";
import { PAYMENT_CHECK_STATUSES, paymentCheckSince } from "@/lib/orders/payment-check";
import { scheduledLaterFrom, type ScheduledLater, type ScheduledLaterRow } from "@/lib/orders/scheduled-later";
import { parseStockPins, STOCK_PINS_KEY } from "@/lib/orders/stock-pins";
import { WAITING_STATUSES, waitingBeforeRange, type WaitingOrder } from "@/lib/orders/waiting-before";
import { WHATSAPP_UNSENT_REASONS, WHATSAPP_UNSENT_STATUSES, whatsappUnsentSince } from "@/lib/orders/whatsapp-unsent";
import type { ChatConversation, ChatMember } from "@/types/chat";
import type { FilterPreset, MessageTemplate } from "@/types/order";

/**
 * The small reads that fill in around a page once its own data is in: the
 * bell, the chat list, the queue counts beside the orders list. They leave
 * together, so the browser asks for them in one request (lib/side-read.ts,
 * GET /api/reads) instead of one each, every one with a CORS preflight.
 *
 * They run on the server with the caller's own client, so row security
 * answers exactly as it does in the browser. `tenantId` is the caller's
 * current shop as their profile says, never a value the request names.
 *
 * A read belongs here when it takes no arguments beyond the shop and nobody
 * waits on it to see the page.
 */
type SideReadFn = (client: SupabaseClient, tenantId: string) => Promise<unknown>;

const ids = (rows: { id: string }[] | null): string[] => (rows ?? []).map((row) => row.id);

export type ConversationRow = ChatConversation & {
    members: Pick<ChatMember, "user_id" | "last_read_at" | "role" | "muted">[];
};

export const SIDE_READS = {
    /** The bell's first page, unfiltered, as notification_feed returns it. */
    notificationFeed: async (client: SupabaseClient): Promise<Record<string, unknown>[]> => {
        const { data, error } = await client.rpc("notification_feed", { p_limit: FEED_PAGE_SIZE, p_filter: "all" });
        if (error) throw error;
        return data ?? [];
    },

    /** Lines the bell counts as unread. */
    notificationUnread: async (client: SupabaseClient): Promise<number> => {
        const { data, error } = await client.rpc("notification_unread_count");
        if (error) throw error;
        return typeof data === "number" ? data : 0;
    },

    /** The chat list with each conversation's unread count (chat_unread_counts, counted server-side). */
    conversations: async (client: SupabaseClient): Promise<{ rows: ConversationRow[]; unread: { conversation_id: string; unread: number }[] }> => {
        const [convs, unread] = await Promise.all([
            client
                .from("chat_conversations")
                .select("*, members:chat_members(user_id,last_read_at,role,muted)")
                .is("archived_at", null)
                .order("last_message_at", { ascending: false, nullsFirst: false }),
            client.rpc("chat_unread_counts"),
        ]);
        if (convs.error) throw convs.error;
        return { rows: (convs.data ?? []) as unknown as ConversationRow[], unread: unread.data ?? [] };
    },

    /** Real customer orders so far, counted by the billing rule itself. */
    trialOrderCount: async (client: SupabaseClient, tenantId: string): Promise<number | null> => {
        const { data, error } = await client.rpc("trial_order_count", { p_tenant_id: tenantId });
        if (error) throw error;
        return data;
    },

    /** The shop's automatic WhatsApp settings, every field filled in. */
    autoSend: async (client: SupabaseClient, tenantId: string): Promise<AutoSendSettings> => {
        const { data, error } = await client
            .from("app_settings")
            .select("value")
            .eq("tenant_id", tenantId)
            .eq("key", AUTO_SEND_SETTINGS_KEY)
            .maybeSingle();
        if (error) throw error;
        return parseAutoSendSettings(data?.value ?? null);
    },

    messageTemplates: async (client: SupabaseClient): Promise<MessageTemplate[]> => {
        const { data, error } = await client.from("message_templates").select("*").eq("is_active", true).order("sort_order");
        if (error) throw error;
        return data ?? [];
    },

    blacklist: async (client: SupabaseClient, tenantId: string): Promise<BlacklistEntry[]> => {
        const { data, error } = await client.from("blacklist").select("phone, reason, notes, added_by").eq("tenant_id", tenantId);
        if (error) throw error;
        return data ?? [];
    },

    /** Saved views of the orders page. */
    orderViews: async (client: SupabaseClient): Promise<FilterPreset[]> => {
        const { data, error } = await client
            .from("filter_presets")
            .select("id, name, filters, page, created_by, created_at")
            .eq("page", "orders")
            .order("created_at", { ascending: true });
        if (error) throw error;
        return (data ?? []) as FilterPreset[];
    },

    /** Saved product pins of Stock today; null when the shop never chose. */
    stockPins: async (client: SupabaseClient, tenantId: string): Promise<string[] | null> => {
        const { data, error } = await client
            .from("app_settings")
            .select("value")
            .eq("tenant_id", tenantId)
            .eq("key", STOCK_PINS_KEY)
            .maybeSingle();
        if (error) throw error;
        return parseStockPins(data?.value);
    },

    /** Whether the shop has ever had an order (any status, trash included). */
    hasOrders: async (client: SupabaseClient, tenantId: string): Promise<boolean> => {
        const { data, error } = await client.from("orders").select("id").eq("tenant_id", tenantId).limit(1);
        if (error) throw error;
        return (data?.length ?? 0) > 0;
    },

    /** Whether the shop normally charges delivery, from its latest delivery orders. */
    chargesDelivery: async (client: SupabaseClient, tenantId: string): Promise<boolean> => {
        // Shop and take-away orders deliver nothing, refunds and test orders
        // say nothing about what customers are charged, and an abandoned
        // cart is not an order yet.
        const { data, error } = await client
            .from("orders")
            .select("delivery_fee")
            .eq("tenant_id", tenantId)
            .is("deleted_at", null)
            .not("is_return", "is", true)
            .not("is_shop_order", "is", true)
            .not("is_test", "is", true)
            .neq("status", "pending_checkout")
            .order("created_at", { ascending: false })
            .limit(DELIVERY_HABIT_SAMPLE);
        if (error) throw error;
        return chargesDeliveryNormally((data ?? []).map((row) => row.delivery_fee));
    },

    /** Delivered orders of the last 30 days whose payment nobody has checked, across all dates. */
    paymentUnchecked: async (client: SupabaseClient, tenantId: string): Promise<string[]> => {
        const since = paymentCheckSince();
        const { data, error } = await client
            .from("orders")
            .select("id")
            .eq("tenant_id", tenantId)
            .in("status", [...PAYMENT_CHECK_STATUSES])
            .eq("is_reviewed", false)
            .is("take_kind", null)
            .is("deleted_at", null)
            .eq("is_archived", false)
            .or(`delivered_at.gte.${since},and(delivered_at.is.null,updated_at.gte.${since})`);
        if (error) throw error;
        return ids(data);
    },

    /** Orders of the last 30 days whose automatic WhatsApp did not go out, across all dates. */
    whatsappUnsent: async (client: SupabaseClient, tenantId: string): Promise<string[]> => {
        const { data, error } = await client
            .from("orders")
            .select("id")
            .eq("tenant_id", tenantId)
            .eq("needs_attention", true)
            .overlaps("attention_reasons", [...WHATSAPP_UNSENT_REASONS])
            .in("status", [...WHATSAPP_UNSENT_STATUSES])
            .is("deleted_at", null)
            .eq("is_archived", false)
            .gte("created_at", whatsappUnsentSince());
        if (error) throw error;
        return ids(data);
    },

    /** Orders of the last 30 days that came in while the shop was billing-locked. */
    lockTimeOrders: async (client: SupabaseClient, tenantId: string): Promise<string[]> => {
        const { data, error } = await client
            .from("orders")
            .select("id")
            .eq("tenant_id", tenantId)
            .in("billing_phase", [...LOCK_PHASES])
            .is("deleted_at", null)
            .eq("is_archived", false)
            .gte("created_at", lockOrdersSince());
        if (error) throw error;
        return ids(data);
    },

    /** Confirmed orders parked for a day after today, across all order dates. */
    scheduledLater: async (client: SupabaseClient, tenantId: string): Promise<ScheduledLater | null> => {
        const { data, error } = await client
            .from("orders")
            .select("id, scheduled_date")
            .eq("tenant_id", tenantId)
            .eq("status", "confirmed")
            .gt("scheduled_date", baghdadDayKey())
            .is("take_kind", null)
            .is("deleted_at", null)
            .eq("is_archived", false);
        if (error) throw error;
        return scheduledLaterFrom((data ?? []) as ScheduledLaterRow[]);
    },

    /** Orders from before today still waiting for the shop, newest first (lib/orders/waiting-before.ts). */
    waitingBefore: async (client: SupabaseClient, tenantId: string): Promise<WaitingOrder[]> => {
        const today = baghdadDayKey();
        const { from, until } = waitingBeforeRange(today);
        const { data, error } = await client
            .from("orders")
            .select("id, status, scheduled_date")
            .eq("tenant_id", tenantId)
            .in("status", [...WAITING_STATUSES])
            .gte("created_at", from)
            .lt("created_at", until)
            // One parked for today is in today's list, one parked for later is not due.
            .or(`scheduled_date.is.null,scheduled_date.lt.${today}`)
            .is("take_kind", null)
            .not("is_test", "is", true)
            .not("guide_practice", "is", true)
            .is("deleted_at", null)
            .eq("is_archived", false)
            .order("created_at", { ascending: false });
        if (error) throw error;
        return (data ?? []) as WaitingOrder[];
    },
} satisfies Record<string, SideReadFn>;

export type SideReadName = keyof typeof SIDE_READS;
export type SideReadData<N extends SideReadName> = Awaited<ReturnType<(typeof SIDE_READS)[N]>>;

export const isSideReadName = (name: string): name is SideReadName => Object.hasOwn(SIDE_READS, name);

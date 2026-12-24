"use client";

import { useCallback, useEffect, useId } from "react";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { useAuth } from "@/components/auth/auth-provider";
import { supabase } from "@/lib/supabase";
import { authedFetch } from "@/lib/authed-fetch";
import { primeTicketTurn, type PrimeTicketTurn } from "@/lib/prime/ticket-turn";
import { primeReadError, retryPrimeRead } from "@/lib/prime/read-error";

const ticketSchema = z.object({
    ticketId: z.number(),
    caseId: z.number(),
    orderId: z.string(),
    orderNumber: z.string(),
    customerName: z.string().nullable(),
    subject: z.string().nullable(),
    open: z.boolean(),
    latestMessage: z.string().nullable(),
    at: z.string().nullable(),
});
export type PrimeTicketView = z.infer<typeof ticketSchema>;

const subjectSchema = z.object({ code: z.string(), name: z.string() });
export type PrimeTicketSubjectView = z.infer<typeof subjectSchema>;

const listAnswer = z.union([
    z.object({ success: z.literal(true), connected: z.literal(false) }),
    z.object({ success: z.literal(true), connected: z.literal(true), tickets: z.array(ticketSchema), subjects: z.array(subjectSchema) }),
]);

const messageSchema = z.object({
    id: z.number().nullable(),
    text: z.string().nullable(),
    at: z.string().nullable(),
    sender: z.string().nullable(),
    fromPrime: z.boolean(),
    mediaUrl: z.string().nullable(),
});
export type PrimeTicketMessageView = z.infer<typeof messageSchema>;

const chatAnswer = z.object({ success: z.literal(true), connected: z.literal(true), open: z.boolean(), messages: z.array(messageSchema) });

const writeAnswer = z.union([
    z.object({ success: z.literal(true), ticketId: z.number().optional() }),
    z.object({ success: z.literal(false), reason: z.string().optional(), message: z.string().optional(), error: z.string().optional() }),
]);
export type PrimeTicketWriteAnswer = z.infer<typeof writeAnswer>;

const ticketsKey = (tenantId: string | null | undefined) => ["prime-tickets", tenantId] as const;
const REFRESH_MS = 2 * 60_000;

/**
 * Refreshes the tickets (and an open chat) the moment Prime replies: Prime's
 * webhook writes a prime.ticket_reply notice (lib/prime/ticket-reply), and
 * RLS lets through only the store's own.
 */
function usePrimeTicketReplies(enabled: boolean) {
    const { tenantId } = useAuth();
    const queryClient = useQueryClient();
    const instanceId = useId();
    useEffect(() => {
        if (!enabled || !tenantId) return;
        const channel = supabase
            .channel(`prime-ticket-replies:${tenantId}:${instanceId}`)
            .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: "type=eq.prime.ticket_reply" }, () => {
                void queryClient.invalidateQueries({ queryKey: ticketsKey(tenantId) });
            })
            .subscribe();
        return () => {
            void supabase.removeChannel(channel);
        };
    }, [enabled, tenantId, instanceId, queryClient]);
}

/** The store's tickets with Prime, and the subjects a new ticket can take; live on Prime's replies. */
export function usePrimeTickets(enabled: boolean) {
    const { session, tenantId } = useAuth();
    const token = session?.access_token;
    usePrimeTicketReplies(enabled);
    return useQuery({
        queryKey: ticketsKey(tenantId),
        enabled: enabled && !!token,
        staleTime: 60_000,
        refetchInterval: enabled ? REFRESH_MS : false,
        retry: retryPrimeRead,
        queryFn: async () => {
            const res = await authedFetch("/api/prime/tickets", { });
            if (!res.ok) throw await primeReadError(res, "Prime tickets");
            return listAnswer.parse(await res.json());
        },
    });
}

/** One ticket's chat, under a key the tab, the drawer and the ticket turns share, so it is read once. */
function ticketChatQuery(tenantId: string | null | undefined, ticketId: number | null, signedIn: boolean) {
    return {
        queryKey: [...ticketsKey(tenantId), ticketId],
        enabled: ticketId !== null && signedIn,
        staleTime: 30_000,
        queryFn: async () => {
            const res = await authedFetch(`/api/prime/tickets?id=${ticketId}`, { });
            if (!res.ok) throw new Error(`Prime ticket failed: ${res.status}`);
            return chatAnswer.parse(await res.json());
        },
    };
}

/** One ticket's chat, read while it is open on screen. */
export function usePrimeTicketChat(ticketId: number | null) {
    const { session, tenantId } = useAuth();
    return useQuery({ ...ticketChatQuery(tenantId, ticketId, !!session?.access_token), refetchInterval: ticketId !== null ? 60_000 : false });
}

/** The newest open tickets whose chats are read to know whose turn it is; a shop rarely has more than a few open. */
const TURNS_READ = 12;
const TURNS_STALE_MS = 10 * 60_000;

/**
 * Whose turn each open ticket is, by ticket id. Prime's list does not say who
 * wrote last, so each open chat is read once and again when Prime replies
 * (the reply notice refreshes everything under the tickets key).
 */
export function usePrimeTicketTurns(tickets: readonly PrimeTicketView[]): ReadonlyMap<number, PrimeTicketTurn> {
    const { session, tenantId } = useAuth();
    const signedIn = !!session?.access_token;
    const open = tickets.filter((x) => x.open).slice(0, TURNS_READ);
    return useQueries({
        queries: open.map((ticket) => ({ ...ticketChatQuery(tenantId, ticket.ticketId, signedIn), staleTime: TURNS_STALE_MS })),
        combine: (chats) =>
            new Map(
                chats.flatMap((chat, i) => {
                    const turn = chat.data ? primeTicketTurn(chat.data) : null;
                    return turn ? [[open[i].ticketId, turn] as const] : [];
                }),
            ),
    });
}

/** Opens a ticket on an order's parcel, or writes into a ticket; refreshes the tickets after. */
export function usePrimeTicketWrite() {
    const { session, tenantId } = useAuth();
    const token = session?.access_token;
    const queryClient = useQueryClient();
    return useCallback(
        async (body: { action: "open"; orderId: string; subjectCode: string; message: string } | { action: "message"; ticketId: number; message: string }) => {
            if (!token) throw new Error("Not signed in");
            const res = await authedFetch("/api/prime/tickets", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body),
            });
            const answer = writeAnswer.parse(await res.json().catch(() => ({ success: false })));
            await queryClient.invalidateQueries({ queryKey: ticketsKey(tenantId) });
            return answer;
        },
        [token, tenantId, queryClient],
    );
}

const parcelSchema = z.object({
    order_id: z.string(),
    orders: z.object({ order_id: z.string().nullable(), customer_name: z.string().nullable() }),
});

/** The order behind an order number when its parcel went to Prime, for a ticket on a parcel that is not on today's board. */
export function usePrimeFindParcel() {
    const { tenantId } = useAuth();
    return useCallback(
        async (orderNumber: string): Promise<{ orderId: string; label: string } | null> => {
            if (!tenantId) throw new Error("No active tenant");
            const { data, error } = await supabase
                .from("prime_shipments")
                .select("order_id, orders!inner(order_id, customer_name)")
                .eq("tenant_id", tenantId)
                .eq("orders.order_id", orderNumber)
                .limit(1);
            if (error) throw error;
            const row = z.array(parcelSchema).parse(data ?? [])[0];
            if (!row) return null;
            const number = row.orders.order_id ?? orderNumber;
            return { orderId: row.order_id, label: row.orders.customer_name ? `${row.orders.customer_name} · ${number}` : number };
        },
        [tenantId],
    );
}

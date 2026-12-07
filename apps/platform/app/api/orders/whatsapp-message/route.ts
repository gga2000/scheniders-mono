import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { FERMI_ORDER_TEMPLATE_BODIES, type CustomTemplateField } from "@scheniders/shared/whatsapp-custom-templates";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { loadCustomTemplate, loadStoreContact, orderTemplateValues, sanitizeTemplateVar } from "@/lib/interakt";
import { ORDER_READ_COLUMNS } from "@/lib/repositories/order-columns";
import { createSupabaseServerClientWithToken } from "@/lib/supabase-server";
import { withFailureReport } from "@/lib/job-monitor";
import type { OrderMessage } from "@/lib/whatsapp-message-text";
import type { Order } from "@/types/order";

export const dynamic = "force-dynamic";

const querySchema = z.object({
    orderId: z.string().uuid(),
    type: z.enum(["confirmation", "reminder", "discount"]),
    number: z.enum(["first", "second"]).default("first"),
});

/**
 * GET /api/orders/whatsapp-message?orderId=&type=&number=first|second
 * The order message as the customer will read it, for the message window's
 * preview: the same wording (Fermi's, or the shop's live custom one) and the
 * same values the send route puts in it (lib/interakt). Any member may read
 * it; the order is read under the caller's own RLS, as the send route does.
 * The number is named, not sent, so no phone travels in the address.
 */
async function handleGET(request: NextRequest) {
    const caller = await requireRequestCaller(request, "member");
    if (!caller.ok) return caller.response;

    const parsed = querySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
    if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    const { orderId, type: templateType, number } = parsed.data;

    const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
    const { data: order, error } = await createSupabaseServerClientWithToken(token)
        .from("orders")
        .select(ORDER_READ_COLUMNS)
        .eq("id", orderId)
        .eq("tenant_id", caller.tenantId)
        .maybeSingle<Order>();
    if (error || !order) return NextResponse.json({ error: "Order not found" }, { status: 404 });

    const overridePhone = number === "second" ? order.secondary_phone?.trim() || null : undefined;
    if (overridePhone === null) return NextResponse.json({ error: "This order has no second number" }, { status: 400 });

    const [store, custom] = await Promise.all([loadStoreContact(caller.tenantId), loadCustomTemplate(caller.tenantId, templateType)]);
    // Without the store's WhatsApp number nothing can be sent (lib/interakt STORE_WHATSAPP_MISSING).
    if (!store) return NextResponse.json({ error: "store_contact_missing" }, { status: 409 });

    const raw = orderTemplateValues(order, store, templateType, overridePhone);
    const values = Object.fromEntries(
        Object.entries(raw).map(([key, value]) => [key, sanitizeTemplateVar(value)]),
    ) as Record<CustomTemplateField, string>;
    const message: OrderMessage = { body: custom?.body ?? FERMI_ORDER_TEMPLATE_BODIES[templateType], values, custom: !!custom };
    return NextResponse.json(message);
}

export const GET = withFailureReport("api/orders/whatsapp-message GET", handleGET);

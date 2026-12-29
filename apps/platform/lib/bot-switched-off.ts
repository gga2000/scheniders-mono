import type { createSupabaseServiceClient } from "@/lib/supabase-server";
import type { AutoSendSettings } from "@/lib/auto-send-settings";
import { shopHasFeature } from "@/lib/plan-gate";

/**
 * Whether the shop turned its WhatsApp bot off (the main switch in the orders
 * page panel, Ali 12-07): then nothing goes out by itself. A shop whose plan
 * has no bot cannot turn that switch on, so for it only the message's own
 * switch counts.
 */
export async function botSwitchedOff(db: ReturnType<typeof createSupabaseServiceClient>, tenantId: string, settings: AutoSendSettings): Promise<boolean> {
    if (settings.enabled) return false;
    const bot = await shopHasFeature(db, tenantId, "whatsapp.auto");
    if (!bot.ok) throw new Error(bot.error);
    return bot.allowed;
}

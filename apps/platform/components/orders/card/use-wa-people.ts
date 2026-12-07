"use client";

import { useMemo } from "react";
import { useTenantMembers } from "@/hooks/chat/use-tenant-members";
import type { WaSender } from "@/lib/orders/whatsapp-steps";
import type { Order } from "@/types/order";
import type { WaPeople } from "./whatsapp-steps-text";

/** Who sent a message from the app: a team member's name and photo, or the name stamped on the order. */
export function useWaPeople(order: Order): WaPeople {
    const { data: members } = useTenantMembers();
    return useMemo(() => {
        const byId = new Map((members ?? []).map((m) => [m.user_id, { name: m.display_name, avatar: m.avatar_url }]));
        const stampName = order.last_followup_by_name?.trim() || null;
        const stampAvatar = order.last_followup_by_avatar && order.last_followup_by_avatar !== "bot" ? order.last_followup_by_avatar : null;
        return {
            of(sender: WaSender) {
                if (sender.kind === "bot") return null;
                if (sender.userId) return byId.get(sender.userId) ?? { name: null, avatar: null };
                return { name: sender.name, avatar: sender.name && sender.name === stampName ? stampAvatar : null };
            },
        };
    }, [members, order.last_followup_by_name, order.last_followup_by_avatar]);
}

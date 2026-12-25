"use client";

import { useMemo } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { usePermission } from "@/hooks/use-permission";
import { CARD_FACTS, type CardFact } from "@/lib/products/card-facts";
import { PERMISSIONS } from "@/lib/permissions";
import { useProductStore } from "@/store/use-product-store";

const NONE_HIDDEN: readonly CardFact[] = [];

/**
 * What the signed-in person shows on their product cards. The choice is kept
 * per person on this computer, so two people sharing it each keep their own.
 */
export function useCardFacts(): {
    /** The facts this person may choose from: margin needs the right to see cost. */
    available: readonly CardFact[];
    shows: (fact: CardFact) => boolean;
    toggle: (fact: CardFact) => void;
} {
    const { user } = useAuth();
    const { can } = usePermission();
    const personId = user?.id ?? "";
    const canSeeCost = can(PERMISSIONS.MANAGE_PRODUCTS);
    const hidden = useProductStore((s) => s.hiddenCardFacts[personId]) ?? NONE_HIDDEN;
    const toggleCardFact = useProductStore((s) => s.toggleCardFact);

    return useMemo(() => {
        const available = CARD_FACTS.filter((fact) => fact !== "margin" || canSeeCost);
        return {
            available,
            shows: (fact) => available.includes(fact) && !hidden.includes(fact),
            toggle: (fact) => toggleCardFact(personId, fact),
        };
    }, [canSeeCost, hidden, toggleCardFact, personId]);
}

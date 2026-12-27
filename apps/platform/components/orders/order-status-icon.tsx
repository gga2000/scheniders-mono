"use client";

import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { ICON_BY_KEY } from "@/lib/order-status-icons";
import { cn } from "@/lib/utils";
import "./order-status-icon.css";

/** A return order reads by its refund words; it carries the returns picture. */
const RETURN_ICON = RotateCcw;

/** The picture of a status. When the status changes while it is on the page, the new picture plays once (order-status-icon.css). */
export function OrderStatusIcon({
    status,
    isReturn = false,
    className,
}: {
    status: string;
    isReturn?: boolean;
    className?: string;
}) {
    const Icon = isReturn ? RETURN_ICON : ICON_BY_KEY[status];
    const shows = isReturn ? "return" : status;
    const [seen, setSeen] = useState(shows);
    const [changes, setChanges] = useState(0);
    if (seen !== shows) {
        setSeen(shows);
        setChanges(changes + 1);
    }
    if (!Icon) return null;
    return <Icon key={shows} aria-hidden="true" data-status-icon={shows} data-turn={changes % 2} strokeWidth={2.25} className={cn("h-3 w-3 shrink-0", changes > 0 && "status-plays", className)} />;
}

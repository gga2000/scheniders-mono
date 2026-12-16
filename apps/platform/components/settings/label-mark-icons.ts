import { Ban, Banknote, BatteryCharging, ChevronsUp, Clock, Droplet, Eye, Layers, Pencil, Shirt, ThermometerSnowflake, Umbrella, Weight, Wine, type LucideIcon } from "lucide-react";
import type { LabelRuleKind, LabelWarningKey } from "@/lib/dispatch-label";

/** On-screen icons for the label's tape warnings (Settings > Label and the product page). */
export const WARNING_ICONS: Record<LabelWarningKey, LucideIcon> = {
    glass: Wine,
    cool: ThermometerSnowflake,
    up: ChevronsUp,
    dry: Umbrella,
    liquid: Droplet,
    stack: Layers,
    fast: Clock,
    battery: BatteryCharging,
    heavy: Weight,
    own: Pencil,
};

/** On-screen icons for the label's rule box kinds. */
export const RULE_ICONS: Record<LabelRuleKind, LucideIcon> = { noopen: Ban, check: Eye, tryon: Shirt, pay: Banknote, own: Pencil };

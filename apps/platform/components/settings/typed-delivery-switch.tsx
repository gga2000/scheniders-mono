"use client";

import { Label } from "@scheniders/ui/label";
import { Switch } from "@scheniders/ui/switch";
import { useAddsDelivery } from "@/hooks/use-adds-delivery";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";

/**
 * Settings › Delivery fees: whether an order typed by hand starts with the
 * shop's delivery price on it. A shop whose prices include delivery switches
 * it off here, or from the New order window (create-order-delivery-stop).
 */
export function TypedDeliverySwitch() {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { known, adds, setAdds, canChange } = useAddsDelivery();
    // Never a switch that shows the default while the shop's own choice is still being read.
    if (!known) return null;

    const change = async (next: boolean) => {
        const { success } = await setAdds(next);
        if (!success) toast.error(t("settings.fees.typed.failed"));
    };

    return (
        <div data-setting="typed-order-delivery" className="pastel-card flex items-center justify-between gap-4 p-4">
            <Label htmlFor="typed-order-delivery" className="flex min-w-0 flex-col gap-1 text-foreground">
                <span>{t("settings.fees.typed.title")}</span>
                <span id="typed-order-delivery-hint" dir={dir} className="text-left text-xs font-normal leading-5 text-muted-foreground">
                    {t(adds ? "settings.fees.typed.on" : "settings.fees.typed.off")}
                </span>
            </Label>
            <Switch
                id="typed-order-delivery"
                aria-describedby="typed-order-delivery-hint"
                checked={adds}
                disabled={!canChange}
                onCheckedChange={(next) => void change(next)}
            />
        </div>
    );
}

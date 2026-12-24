"use client";

import { SalariesTab } from "@/components/salary/salaries-tab";
import { useLanguage } from "@/hooks/use-language";

// Access is checked by PageGuard in the dashboard layout (lib/route-permissions.ts: "/salaries").
export default function SalariesPage() {
    const { t } = useLanguage();
    return (
        <div className="mx-auto max-w-[1480px] space-y-5 px-4 py-6 md:px-6 lg:px-8">
            <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.02em] text-foreground">{t("fin.tab.salaries")}</h1>
            <SalariesTab />
        </div>
    );
}

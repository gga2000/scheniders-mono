"use client";

import { ChevronDown, Download, FileSpreadsheet, FileText, Printer } from "lucide-react";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@scheniders/ui/dropdown-menu";
import { useLanguage } from "@/hooks/use-language";

interface ReportsExportMenuProps {
    onExcel: () => void;
    onCsv: () => void;
    onPrint: () => void;
    disabled?: boolean;
}

/** One «تصدير» button, as on Finances, holding the three ways out: Excel, CSV and print. */
export function ReportsExportMenu({ onExcel, onCsv, onPrint, disabled = false }: ReportsExportMenuProps) {
    const { t } = useLanguage();
    const item = "flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px]";
    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                disabled={disabled}
                className="flex items-center gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3.5 py-2.5 text-[13px] font-medium text-foreground transition-colors hover:border-stone-400 disabled:opacity-50"
                data-testid="reports-export"
            >
                <Download className="size-4" aria-hidden="true" />
                {t("reports.export")}
                <ChevronDown className="size-3.5 text-muted" aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-[180px] rounded-xl p-1">
                <DropdownMenuItem className={item} onSelect={onExcel} data-testid="reports-export-excel">
                    <FileSpreadsheet className="size-4" aria-hidden="true" />
                    {t("reports.exportMenu.excel")}
                </DropdownMenuItem>
                <DropdownMenuItem className={item} onSelect={onCsv} data-testid="reports-export-csv">
                    <FileText className="size-4" aria-hidden="true" />
                    {t("reports.exportMenu.csv")}
                </DropdownMenuItem>
                <DropdownMenuItem className={item} onSelect={onPrint} data-testid="reports-export-print">
                    <Printer className="size-4" aria-hidden="true" />
                    {t("reports.exportMenu.print")}
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

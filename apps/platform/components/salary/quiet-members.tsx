"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { arIQ } from "@/lib/date-fns-iraqi";
import { formatPayrollDate } from "@/lib/payroll-date";
import { useLanguage } from "@/hooks/use-language";
import type { EmployeePayrollData } from "@/types/salary";
import { MemberAvatar } from "./member-avatar";

interface QuietMembersProps {
    members: readonly EmployeePayrollData[];
    /** The full card of a member, shown under their line once it is opened. */
    renderCard: (data: EmployeePayrollData, index: number) => ReactNode;
}

/** The members with nothing to pay now: a line each, and the full card (advance, penalty, bonus, settings) on a tap. */
export function QuietMembers({ members, renderCard }: QuietMembersProps) {
    const { t, language } = useLanguage();
    const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
    const toggle = (id: string) => setOpen((prev) => {
        const next = new Set(prev);
        if (!next.delete(id)) next.add(id);
        return next;
    });
    const day = (date: string) => formatPayrollDate(date, language === "ar" ? "d MMM yyyy" : "MMM d, yyyy", language === "ar" ? arIQ : undefined);

    return (
        <section className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)]" data-testid="quiet-members">
            <h3 className="px-5 pb-2 pt-4 text-[13px] font-medium text-muted"><bdi>{t("payroll.quiet.title")}</bdi></h3>
            <ul className="divide-y divide-[var(--card-border)]/60">
                {members.map((data) => {
                    const { employee, lastPayrollDate, overlappingPayroll } = data;
                    const name = employee.displayName || employee.email.split("@")[0];
                    const expanded = open.has(employee.id);
                    return (
                        <li key={employee.id}>
                            <button
                                type="button"
                                aria-expanded={expanded}
                                onClick={() => toggle(employee.id)}
                                className="flex w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-[var(--background)]"
                            >
                                <MemberAvatar name={name} avatarUrl={employee.avatarUrl} size="sm" />
                                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">
                                    <bdi>{name}</bdi>
                                    <span className="ms-2 text-xs font-normal text-muted">{t(`payroll.roles.${employee.role}`, employee.role)}</span>
                                </span>
                                <bdi className="text-xs text-muted max-md:hidden">
                                    {lastPayrollDate ? `${t("payroll.card.lastPaid")} ${day(lastPayrollDate)}` : t("payroll.quiet.never")}
                                </bdi>
                                <span className="w-28 text-right text-xs text-muted">
                                    <bdi>{t(overlappingPayroll?.fullyCovered ? "payroll.card.paid" : "payroll.quiet.nothing")}</bdi>
                                </span>
                                <ChevronDown className={cn("size-4 shrink-0 text-muted transition-transform", expanded && "rotate-180")} aria-hidden="true" />
                            </button>
                            {expanded && <div className="max-w-md px-5 pb-4">{renderCard(data, 0)}</div>}
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}

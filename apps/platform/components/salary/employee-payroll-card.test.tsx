import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { LanguageProvider } from "@/components/providers/language-provider";
import { EmployeePayrollCard } from "./employee-payroll-card";
import { payrollEmployees } from "../../stories/payroll-fixtures";
import type { EmployeePayrollData } from "@/types/salary";

afterEach(cleanup);

const noop = async () => undefined;

function renderCard(data: EmployeePayrollData) {
    localStorage.setItem("schneiders_language", "en");
    render(
        <LanguageProvider>
            <EmployeePayrollCard
                data={data}
                globalPeriodStart="2026-10-01"
                globalPeriodEnd="2026-10-31"
                onAddAdvance={noop}
                onAddPenalty={noop}
                onAddBonus={noop}
                onMarkAsPaid={() => undefined}
                onVoidPayment={noop}
                onUpdateConfig={noop}
                onPeriodOverride={() => undefined}
                onClearPeriodOverride={() => undefined}
                onHide={() => undefined}
                loadConfigHistory={async () => []}
                hasOverride={false}
            />
        </LanguageProvider>,
    );
}

describe("EmployeePayrollCard ledger", () => {
    it("shows the paid order bonus and lists replacements/refunds as not counted, not as deductions", () => {
        renderCard(payrollEmployees[0]);
        expect(screen.getByText("+212,000")).toBeTruthy();
        expect(screen.queryByText("−6,000")).toBeNull();
        expect(screen.getByText(/Not counted: 6 replacements, 4 refunds/)).toBeTruthy();
        // Before deductions = base + paid order bonus + bonuses = what the payslip calls gross.
        expect(screen.getByText("862,000")).toBeTruthy();
    });

    it("uses the kept share of a partly refunded order", () => {
        const base = payrollEmployees[1];
        const partial: EmployeePayrollData = {
            ...base,
            calculation: { ...base.calculation, orderBonus: 140500, grossSalary: 690500, netSalary: 665500 },
        };
        renderCard(partial);
        expect(screen.getByText("+140,500")).toBeTruthy();
        expect(screen.getByText(/140\.5×1,000/)).toBeTruthy();
    });

    it("a paid period shows what was handed over, not the net (PT-14)", () => {
        renderCard({
            ...payrollEmployees[0],
            overlappingPayroll: { id: "r1", period_start: "2026-10-01", period_end: "2026-10-31", net_salary: 150_001, amount_paid: 0, paid_at: "2026-10-31T10:00:00Z", fullyCovered: true },
        });
        expect(screen.queryByText(/150,001/)).toBeNull();
        expect(screen.getByText(/^0 /)).toBeTruthy();
    });

    it("says how many orders come from days the last payroll covered (PT-5)", () => {
        const base = payrollEmployees[0];
        renderCard({ ...base, calculation: { ...base.calculation, lateOrders: 3 } });
        expect(screen.getByText(/^3 of them finished after the last payroll/)).toBeTruthy();
    });

    it("translates the role", () => {
        renderCard(payrollEmployees[2]);
        expect(screen.getByText("Employee")).toBeTruthy();
    });

    it("shows what pay would be if the member's in-transit orders arrive, without changing net pay", () => {
        renderCard(payrollEmployees[0]);
        expect(screen.getByText(/If its 37 in-transit orders arrive/)).toBeTruthy();
        expect(screen.getByText("799,000 IQD")).toBeTruthy();
        expect(screen.getByText("+37,000")).toBeTruthy();
    });

    it("hides the projection when nothing is in transit", () => {
        renderCard(payrollEmployees[2]);
        expect(screen.queryByText(/in-transit orders arrive/)).toBeNull();
    });
});

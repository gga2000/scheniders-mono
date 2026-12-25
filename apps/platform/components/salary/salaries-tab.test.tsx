// Who gets a full card on the Salaries page, and who is folded to a line.

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { EmployeePeriodOverrides } from "@/hooks/use-salaries";
import type { EmployeePayrollData } from "@/types/salary";
import { payrollEmployees } from "../../stories/payroll-fixtures";

const [due] = payrollEmployees;
const nothing = (d: EmployeePayrollData): EmployeePayrollData => ({ ...d, calculation: { ...d.calculation, netSalary: 0 } });

vi.mock("@/hooks/use-salaries", () => ({
    // Changing the member's period leaves them with nothing due.
    useSalaries: (_s: string, _e: string, _m: string, overrides: EmployeePeriodOverrides) => ({
        employeePayrollData: [overrides.has(due.employee.id) ? nothing(due) : due],
        isLoading: false, failed: false, totalPendingAdvances: 0, totalPendingPenalties: 0, periodBreakdown: {}, refresh: vi.fn(),
    }),
}));
vi.mock("@/hooks/use-salary-config", () => ({ useSalaryConfig: () => ({ roleSalaryDefaults: [], refresh: vi.fn() }) }));
vi.mock("@/hooks/use-salary-deductions", () => ({ useSalaryDeductions: () => ({ advances: [], penalties: [], bonuses: [], refresh: vi.fn() }) }));
vi.mock("@/hooks/use-payroll", () => ({ PAYROLL_ORDERS_CHANGED: "x", usePayroll: () => ({ payrollHistory: [], fetchAllHistory: vi.fn() }) }));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: { id: "u1" }, tenantId: "t1" }) }));
vi.mock("@/hooks/use-store-name", () => ({ useStoreName: () => ({ data: "Shop" }) }));
vi.mock("@/components/plans/plan-gate", () => ({ PlanGate: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("./salary-overview-cards", () => ({ SalaryOverviewCards: () => null }));
vi.mock("./salaries-tab-bar", () => ({ SalariesTabBar: () => null }));
vi.mock("./payroll-history-table", () => ({ PayrollHistoryTable: () => null }));
vi.mock("./salary-deductions-tab", () => ({ SalaryDeductionsTab: () => null }));
vi.mock("./role-defaults-modal", () => ({ RoleDefaultsModal: () => null }));
vi.mock("./payslip-preview-modal", () => ({ PayslipPreviewModal: () => null }));
vi.mock("./confirm-payroll-dialog", () => ({ PAYMENT_METHODS: [], ConfirmPayrollDialog: () => null }));
vi.mock("./salaries-command-bar", () => ({ SalariesCommandBar: ({ payableCount }: { payableCount: number }) => <output>{payableCount}</output> }));
vi.mock("./quiet-members", () => ({ QuietMembers: () => <div data-testid="folded" /> }));
vi.mock("./employee-payroll-card", () => ({
    EmployeePayrollCard: ({ data, onPeriodOverride, onClearPeriodOverride }: {
        data: EmployeePayrollData;
        onPeriodOverride: (id: string, start: string, end: string) => void;
        onClearPeriodOverride: (id: string) => void;
    }) => (
        <div data-testid="card">
            <button type="button" onClick={() => onPeriodOverride(data.employee.id, "2026-10-01", "2026-10-02")}>change period</button>
            <button type="button" onClick={() => onClearPeriodOverride(data.employee.id)}>clear period</button>
        </div>
    ),
}));

import { LanguageProvider } from "@/components/providers/language-provider";
import { SalariesTab } from "./salaries-tab";

afterEach(cleanup);

describe("SalariesTab", () => {
    it("keeps the card of a member whose period was just changed to one with nothing due, and leaves them out of Pay all", () => {
        localStorage.setItem("schneiders_language", "en");
        render(<LanguageProvider><SalariesTab /></LanguageProvider>);
        expect(screen.getByRole("status").textContent).toBe("1");

        fireEvent.click(screen.getByText("change period"));
        expect(screen.getByTestId("card")).toBeTruthy();
        expect(screen.queryByTestId("folded")).toBeNull();
        expect(screen.getByRole("status").textContent).toBe("0");

        fireEvent.click(screen.getByText("clear period"));
        expect(screen.getByRole("status").textContent).toBe("1");
    });
});

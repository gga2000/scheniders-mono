import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ReminderSettingsForm } from "./reminder-settings-form";

const reminder = vi.hoisted(() => ({ isLoading: true }));

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key }) }));
vi.mock("@/hooks/use-reminder-settings", () => ({
    useReminderSettings: () => ({
        settings: reminder.isLoading ? undefined : { enabled: true, window: { start_hour: 9, end_hour: 22 } },
        delayHours: 3,
        isLoading: reminder.isLoading,
        isSaving: false,
        save: vi.fn(),
    }),
}));

afterEach(cleanup);

it("goes from loading to the saved hours without stopping the page", () => {
    const { rerender } = render(<ReminderSettingsForm />);
    expect(screen.getByText("common.loading")).toBeTruthy();
    reminder.isLoading = false;
    rerender(<ReminderSettingsForm />);
    expect(screen.getByRole<HTMLSelectElement>("combobox", { name: "settings.reminder.between" }).value).toBe("9");
});

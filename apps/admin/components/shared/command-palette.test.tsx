// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ConsoleLangProvider, type ConsoleLang } from "@/lib/console-lang";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/hooks/use-admin-auth", () => ({ useAdminAuth: () => ({ role: "super_admin" }) }));

const { CommandPalette } = await import("./command-palette");
const show = (lang: ConsoleLang) =>
  render(
    <ConsoleLangProvider lang={lang}>
      <CommandPalette isOpen onClose={vi.fn()} />
    </ConsoleLangProvider>,
  );

afterEach(cleanup);

describe("the list of pages", () => {
  it("finds a page by its name in either language, whichever is shown", () => {
    show("ar");
    const box = screen.getByRole("textbox");
    fireEvent.change(box, { target: { value: "trials" } });
    expect(screen.getByText("التجارب")).toBeTruthy();
    expect(screen.queryByText("المحافظ")).toBeNull();
    fireEvent.change(box, { target: { value: "محافظ" } });
    fireEvent.click(screen.getByText("المحافظ"));
    expect(push).toHaveBeenCalledWith("/billing");
  });

  it("shows English names in English", () => {
    show("en");
    expect(screen.getByText("Trials")).toBeTruthy();
    expect(screen.queryByText("التجارب")).toBeNull();
  });
});

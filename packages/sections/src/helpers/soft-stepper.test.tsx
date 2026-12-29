// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SoftStepper } from "./soft-stepper";

afterEach(cleanup);

const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });

it("goes one up and one down, and stops at both ends", () => {
  const change = vi.fn();
  const at = (value: number) => <SoftStepper value={value} min={1} max={3} onChange={change} locale="ar" />;
  const { rerender } = render(at(2));
  fireEvent.click(button("زيادة الكمية"));
  fireEvent.click(button("تقليل الكمية"));
  expect(change.mock.calls).toEqual([[3], [1]]);
  rerender(at(3));
  expect(button("زيادة الكمية").disabled).toBe(true);
  rerender(at(1));
  expect(button("تقليل الكمية").disabled).toBe(true);
});

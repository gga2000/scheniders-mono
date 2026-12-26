// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { changeInNotes } from "@/lib/till/cart";
import { TillNotesFan } from "./till-notes-fan";

afterEach(cleanup);

it("puts every note of the change in the fan, the biggest first", () => {
    const { container } = render(<TillNotesFan notes={changeInNotes(8_250)} />);
    expect([...container.querySelectorAll(".till-note")].map((n) => n.textContent)).toEqual(["5,000", "1,000", "1,000", "1,000", "250"]);
});

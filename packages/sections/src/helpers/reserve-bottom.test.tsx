// @vitest-environment jsdom
import { useRef } from "react";
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useReserveBottom } from "./reserve-bottom";

function Bar({ high }: { high: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useReserveBottom(ref, high > 0);
  // jsdom lays nothing out: the bar says its own height.
  return <div ref={(el) => { ref.current = el; if (el) Object.defineProperty(el, "offsetHeight", { configurable: true, value: high }); }} />;
}
const room = () => document.body.style.paddingBottom;

beforeEach(() => {
  document.body.style.paddingBottom = "12px";
});
afterEach(cleanup);

describe("useReserveBottom", () => {
  it("gives the page the room of its highest bar, and its own back after the last", () => {
    const low = render(<Bar high={64} />);
    expect(room()).toBe("64px");
    const high = render(<Bar high={92} />);
    expect(room()).toBe("92px");
    // Whichever goes first, the other keeps its room.
    high.unmount();
    expect(room()).toBe("64px");
    low.unmount();
    expect(room()).toBe("12px");
  });

  it("asks for nothing while a bar is down", () => {
    render(<Bar high={0} />);
    expect(room()).toBe("12px");
  });
});

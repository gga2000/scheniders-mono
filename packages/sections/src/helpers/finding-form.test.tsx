// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { EARLY_SUBMIT_ATTR, earlyFormScript } from "./early-form";
import { FindingForm } from "./finding-form";

let host: HTMLDivElement;
let root: Root;

beforeAll(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  // What the store's page runs in <head>.
  new Function(earlyFormScript())();
});
beforeEach(async () => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root.render(
      <FindingForm
        endpoint="/api/questions"
        payload={{ tenant_id: "t" }}
        textName="question"
        maxLength={400}
        words={{ text: "askField", phone: "askPhone", send: "askSend" }}
        locale="ar"
        onSent={() => {}}
      />,
    );
  });
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

describe("FindingForm", () => {
  it("answers a press at once, so the page does not dim its button as one that still waits", async () => {
    await act(async () => host.querySelector<HTMLButtonElement>("button")?.click());
    expect(host.querySelector("[role=alert]")?.textContent).toBe("اكتب شوية أكثر.");
    expect(host.querySelector("form")?.hasAttribute(EARLY_SUBMIT_ATTR)).toBe(false);
  });
});

// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { SupportCaseRow } from "@/lib/support";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const idle = vi.hoisted(() => () => ({ mutate: vi.fn(), isPending: false }));
vi.mock("@/hooks/use-support-cases", () => ({
  useSupportCaseAction: idle,
  useSupportMarkSeen: idle,
  useSupportTeam: () => ({ data: [] }),
}));
vi.mock("@/hooks/use-saved-replies", () => ({
  useSavedReplies: () => ({ data: [{ id: "r1", title: "Welcome", body: "هلا {name}", position: 10, updated_at: "2026-11-18T00:00:00Z" }], isLoading: false, isError: false }),
  useAddSavedReply: idle,
  useChangeSavedReply: idle,
  useRemoveSavedReply: idle,
}));

import { SupportConversation } from "./support-conversation";

/*
 * Round 16 (Structure new 8): round 15 put the leave guard on the support
 * reply and staff note, with no test that holds it.
 */
function leaving(): boolean {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

const supportCase = {
  id: "c1",
  tenant_id: "t1",
  opened_by_name: "Ali",
  status: "waiting_us",
  owner_admin_id: null,
  owner_name: null,
  reason: null,
  first_reply_at: null,
  waiting_since: "2026-11-18T00:00:00Z",
  solved_at: null,
  rating: null,
  no_reason: null,
  reopened_count: 0,
  last_message_at: "2026-11-18T00:00:00Z",
  last_message_preview: "مرحبا",
  last_sender_kind: "merchant",
  started_by: "merchant",
  created_at: "2026-11-18T00:00:00Z",
  tenants: null,
} as SupportCaseRow;

/** Opens the Replies menu and presses one. */
const pick = (title: string) => {
  fireEvent.click(screen.getByRole("button", { name: "Replies" }));
  fireEvent.click(screen.getByRole("button", { name: new RegExp(title) }));
};

afterEach(cleanup);

describe("SupportConversation: an unsent reply or note", () => {
  it("asks before the page is left while a reply is typed, and lets it go once it is cleared", () => {
    Element.prototype.scrollIntoView = () => {};
    render(createElement(SupportConversation, { supportCase, messages: [], notes: [] }));
    expect(leaving()).toBe(false);

    const reply = screen.getByLabelText("Reply to the merchant");
    fireEvent.change(reply, { target: { value: "أهلا، شنو رقم الطلب؟" } });
    expect(leaving()).toBe(true);

    fireEvent.change(reply, { target: { value: "" } });
    expect(leaving()).toBe(false);
  });

  it("fills an empty box with a saved reply, and adds it on a new line under what was typed", () => {
    Element.prototype.scrollIntoView = () => {};
    render(createElement(SupportConversation, { supportCase, messages: [], notes: [] }));
    const box = screen.getByLabelText("Reply to the merchant") as HTMLTextAreaElement;
    pick("Welcome");
    expect(box.value).toBe("هلا Ali");

    fireEvent.change(box, { target: { value: "Checked it. " } });
    pick("Welcome");
    expect(box.value).toBe("Checked it.\nهلا Ali");
  });

  it("puts the cursor at the end of the reply box after a saved reply", async () => {
    Element.prototype.scrollIntoView = () => {};
    render(createElement(SupportConversation, { supportCase, messages: [], notes: [] }));
    pick("Welcome");
    const box = screen.getByLabelText("Reply to the merchant") as HTMLTextAreaElement;
    await waitFor(() => expect(document.activeElement).toBe(box));
    expect(box.selectionStart).toBe(box.value.length);
  });

  it("asks while a staff note is typed", () => {
    Element.prototype.scrollIntoView = () => {};
    render(createElement(SupportConversation, { supportCase, messages: [], notes: [] }));
    fireEvent.click(screen.getByText("Staff note"));
    fireEvent.change(screen.getByLabelText("Staff note"), { target: { value: "Checked Prime, waiting on them" } });
    expect(leaving()).toBe(true);
  });
});

/*
 * Speed audit round 2: the open conversation refetches every 5 seconds and
 * each answer signs a new link to the same picture. The picture took the new
 * link each time, so the browser downloaded it again every 5 seconds.
 */
describe("SupportConversation: a picture or voice note from the merchant", () => {
  function withLinks(shot: string, voice: string) {
    return [
      {
        id: "m1",
        case_id: "c1",
        sender_kind: "merchant" as const,
        sender_name: "Ali",
        body: "شوف الشاشة",
        context: { screenshot: "t1/a.jpg", voice: "t1/a.webm" },
        created_at: "2026-11-18T00:00:00Z",
        screenshot_url: shot,
        voice_url: voice,
      },
    ];
  }

  it("keeps the first link across refetches and takes the newest only when the kept one fails", () => {
    Element.prototype.scrollIntoView = () => {};
    const view = render(
      createElement(SupportConversation, { supportCase, messages: withLinks("https://s/shot?token=1", "https://s/voice?token=1"), notes: [] }),
    );
    view.rerender(
      createElement(SupportConversation, { supportCase, messages: withLinks("https://s/shot?token=2", "https://s/voice?token=2"), notes: [] }),
    );

    const picture = screen.getByAltText("Picture of the merchant's screen");
    const voice = screen.getByLabelText("Voice note from the merchant");
    expect(picture.getAttribute("src")).toBe("https://s/shot?token=1");
    expect(voice.getAttribute("src")).toBe("https://s/voice?token=1");
    // Opening it full size uses the newest link, which always works.
    expect(picture.closest("a")?.getAttribute("href")).toBe("https://s/shot?token=2");

    fireEvent.error(picture);
    fireEvent.error(voice);
    expect(picture.getAttribute("src")).toBe("https://s/shot?token=2");
    expect(voice.getAttribute("src")).toBe("https://s/voice?token=2");
  });
});

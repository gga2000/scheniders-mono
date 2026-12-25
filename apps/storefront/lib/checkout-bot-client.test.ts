// @vitest-environment jsdom
// The real BotID library, with a phone whose downloads this file answers.
import { ORDER_ENDPOINT, postOrderWithResubmit, warmOrderRoute } from "@scheniders/sections/helpers/submit-order";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { startCheckoutBotCheck } from "./checkout-bot-client";
import { BOTID_ROUTE_PREFIX, ORDER_ROUTES } from "./checkout-bot-paths";

const CHALLENGE = { b: 1 };
const sent = vi.fn(async (_url: string, _init?: RequestInit) => Response.json({ success: true, orderNumber: "7" }));
const orders = () => sent.mock.calls.filter(([, init]) => init?.method === "POST");

const tags = () => [...document.querySelectorAll<HTMLScriptElement>(`script[src*="${BOTID_ROUTE_PREFIX}"]`)];
/** Waits for the phone to ask for the script, and answers. */
async function answerScript(how: "load" | "error") {
  const tag = await vi.waitFor(() => {
    const last = tags().at(-1);
    if (!last || last.dataset.answered) throw new Error("the script was not asked for");
    return last;
  });
  tag.dataset.answered = how;
  tag.dispatchEvent(new Event(how));
  if (how === "load") (window as unknown as { V_C: { push: (answer: unknown) => void } }).V_C.push(CHALLENGE);
}

beforeEach(() => {
  vi.stubGlobal("fetch", sent);
  for (const level of ["error", "warn", "debug"] as const) vi.spyOn(console, level).mockImplementation(() => {});
  // jsdom does not find a tag by an address with a "?" in it; every browser does.
  const find = document.querySelector.bind(document);
  vi.spyOn(document, "querySelector").mockImplementation((selector: string) => {
    const src = /^script\[src="(.+)"\]$/.exec(selector)?.[1];
    return src ? (tags().find((tag) => tag.getAttribute("src") === src) ?? null) : find(selector);
  });
  startCheckoutBotCheck();
});
afterEach(() => {
  tags().forEach((tag) => tag.remove());
  delete (window as unknown as { V_C?: unknown }).V_C;
  sent.mockClear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("sends an order with the check's answer", async () => {
  const placing = postOrderWithResubmit(ORDER_ENDPOINT, "{}");
  await answerScript("load");
  expect(await placing).toMatchObject({ kind: "answered", ok: true });
  expect(new Headers(orders()[0]?.[1]?.headers).get("x-is-human")).toBe(JSON.stringify(CHALLENGE));
});

it("downloads the script again after a failed download, so the order still goes", async () => {
  const placing = postOrderWithResubmit(ORDER_ENDPOINT, "{}");
  await answerScript("error");
  await answerScript("load");
  expect(await placing).toMatchObject({ kind: "answered", ok: true, data: { orderNumber: "7" } });
  expect(orders()).toHaveLength(1);
});

it.each(ORDER_ROUTES)("downloads the script when the shopper starts the form of %s, not when they press the button", async (route) => {
  warmOrderRoute(route);
  await answerScript("load");
  expect(await postOrderWithResubmit(route, "{}")).toMatchObject({ kind: "answered", ok: true });
  expect(tags()).toHaveLength(1);
});

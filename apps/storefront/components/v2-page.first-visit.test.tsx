// The first page a visitor opens already reads the sb_first cookie its own
// answer sets (Next adds the proxy's cookies to what a page reads), so the
// cookie alone called every shopper a returning one.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import type { PageConfig, RuntimeContext, StoreConfigV2 } from "@scheniders/shared";

vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));
vi.mock("@scheniders/sections", () => ({ RenderPage: () => null, getSection: () => null, pageRuntime: <T,>(r: T): T => r, shownSections: () => [], storeVoice: () => undefined, toSectionTenant: <T,>(t: T): T => t, withFindingSections: <T,>(page: T): T => page, withOfferPicture: <T,>(page: T): T => page }));
vi.mock("@/lib/finding", () => ({ findingFor: async () => undefined }));
vi.mock("@/lib/page-data", () => ({ menuCovers: async () => undefined, loadPickedProducts: vi.fn(async () => []) }));
vi.mock("@/components/experiment-beacon", () => ({ ExperimentBeacon: () => null }));
vi.mock("@/components/funnel-beacon", () => ({ FunnelBeacon: () => null }));
vi.mock("@/components/storefront-globals", () => ({ StorefrontGlobals: () => null }));
vi.mock("@/components/cart-signal", () => ({ CartSignal: () => null }));
vi.mock("@/components/section-reveal", () => ({ SectionReveal: () => null }));

import { cookies, headers } from "next/headers";
import { RenderPage } from "@scheniders/sections";
import { FIRST_SEEN_COOKIE, FIRST_VISIT_HEADER } from "@/lib/first-visit";
import { V2Page } from "./v2-page";

const V2 = {
  segments: [
    { id: "new", rules: [{ kind: "first_visit" }], match: "all" },
    { id: "back", rules: [{ kind: "returning_visitor" }], match: "all" },
    { id: "hour", rules: [{ kind: "first_visit", within_minutes: 60 }], match: "all" },
  ],
} as unknown as StoreConfigV2;

function find(node: ReactNode, type: unknown): ReactElement<{ runtime: RuntimeContext }> | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const hit = find(child, type);
      if (hit) return hit;
    }
    return null;
  }
  if (!isValidElement<{ children?: ReactNode; runtime: RuntimeContext }>(node)) return null;
  return node.type === type ? node : find(node.props.children, type);
}

/** The segments the page's sections are shown for. */
async function segments(view: { first: boolean; seenMinutesAgo: number }): Promise<readonly string[] | undefined> {
  const seen = String(Date.now() - view.seenMinutesAgo * 60_000);
  vi.mocked(cookies).mockResolvedValue({ get: (name: string) => (name === FIRST_SEEN_COOKIE ? { name, value: seen } : undefined) } as never);
  vi.mocked(headers).mockResolvedValue(new Headers({ [FIRST_VISIT_HEADER]: view.first ? "1" : "0" }) as never);
  const page = await V2Page({
    v2: V2,
    page: { page_id: "home", sections: [] } as unknown as PageConfig,
    runtime: { page_id: "home", breakpoint: "mobile", locale: "ar", audience_segments: [], ab_test_arms: {}, now: new Date() } as unknown as RuntimeContext,
    renderCtx: { tenant: { id: "t1" }, products: [], categories: [] } as never,
  });
  return find(page, RenderPage)?.props.runtime.audience_segments;
}

beforeEach(() => vi.clearAllMocks());

describe("new and returning visitors", () => {
  it("shows the first page to a new visitor, though the page reads the cookie it just set", async () => {
    expect(await segments({ first: true, seenMinutesAgo: 0 })).toEqual(["new", "hour"]);
  });
  it("knows a visitor who came back, and how long ago they first came", async () => {
    expect(await segments({ first: false, seenMinutesAgo: 10 })).toEqual(["back", "hour"]);
    expect(await segments({ first: false, seenMinutesAgo: 3 * 24 * 60 })).toEqual(["back"]);
  });
});

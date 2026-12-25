import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { LocaleCode } from "@scheniders/shared";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServiceClient: vi.fn() }));

import { offerStrip } from "@/lib/offer-strip";
import { OfferKeyStrip } from "./offer-key-strip";

const key = {
  codeId: "c",
  code: "SARA10",
  partnerName: "سارة",
  group: null,
  left: null,
  rule: { id: "o", scope: { kind: "store" as const }, condition: {}, reward: { kind: "percent" as const, value: 10 }, isActive: true, startsAt: null, endsAt: null, combines: true },
};
const line = (locale: LocaleCode) => renderToStaticMarkup(<OfferKeyStrip strip={offerStrip({ over: false, code: "SARA10", kind: "code", codeId: "c", landingSlug: null, key }, locale, new Date())} />);

describe("the code strip's direction", () => {
  // The check icon is a Latin word before its font turns it into a picture, so
  // the text can never be asked for its own direction.
  it("follows the shop's language, not the first letter on the line", () => {
    for (const locale of ["ar", "ku"] as const) expect(line(locale)).toMatch(/<p class="[^"]*\[direction:rtl\][^"]*"><span[^>]*><span[^>]*>check_circle/);
    expect(line("en")).not.toContain("direction:rtl");
    expect(line("ar")).toContain("خصم 10%");
    expect(line("ar") + line("en")).not.toContain("dir=");
  });
});

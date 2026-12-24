import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { SIGN_IN_NOTICE_LIMITS } from "@scheniders/shared/signup-whatsapp";
import { SignupWhatsAppCard, signupWhatsAppQuery } from "./signup-whatsapp-card";

/*
 * Security audit A-02: the WhatsApp notice after a computer signs in by QR is
 * a platform template, so like the signup ones it has its own switch here,
 * off until staff turn it on, with the template name beside it.
 */

function draw(signInNotice: boolean): string {
  const client = new QueryClient();
  client.setQueryData(signupWhatsAppQuery.queryKey, {
    settings: { phone_code: false, welcome: false, welcome_video_url: null, sign_in_notice: signInNotice },
    updated_at: "2026-11-29T12:00:00Z",
  });
  return renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(SignupWhatsAppCard, { canEdit: true })));
}

const noticeSwitch = (html: string) => /<input[^>]*data-testid="signup-whatsapp-sign-in-notice"[^>]*>/.exec(html)?.[0] ?? "";

describe("the computer sign-in notice switch", () => {
  it("names its template and shows the saved state", () => {
    const off = draw(false);
    expect(off).toContain("computer_sign_in_notice_v1");
    expect(noticeSwitch(off)).not.toBe("");
    expect(noticeSwitch(off)).not.toContain('checked=""');
    expect(noticeSwitch(draw(true))).toContain('checked=""');
  });

  it("states the same limits the merchant app spends", () => {
    const html = draw(false);
    expect(html).toContain(`At most ${SIGN_IN_NOTICE_LIMITS.shopPerHour} an hour per shop`);
    expect(html).toContain(`${SIGN_IN_NOTICE_LIMITS.shopNumberPerHour} an hour per number in a shop`);
    expect(html).toContain(`${SIGN_IN_NOTICE_LIMITS.numberPerDay} a day per number across all shops`);
  });
});

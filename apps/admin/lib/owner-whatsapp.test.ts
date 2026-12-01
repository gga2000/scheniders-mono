import { describe, expect, it } from "vitest";
import { ownerWhatsAppNumber, whatsAppChatLink } from "./owner-whatsapp";

describe("ownerWhatsAppNumber", () => {
  it.each([
    ["07701234567", "9647701234567"],
    ["0770 123 4567", "9647701234567"],
    ["+964 770 123 4567", "9647701234567"],
    ["009647701234567", "9647701234567"],
    ["٠٧٧٠١٢٣٤٥٦٧", "9647701234567"],
  ])("writes %s as %s for wa.me", (raw, number) => {
    expect(ownerWhatsAppNumber(raw)).toBe(number);
  });

  it.each([null, undefined, "", "0123456", "07701234", "+44 20 7946 0958"])("has no number for %s", (raw) => {
    expect(ownerWhatsAppNumber(raw)).toBeNull();
  });
});

describe("whatsAppChatLink", () => {
  it("opens the chat with the message ready, Arabic and all", () => {
    const link = whatsAppChatLink("9647701234567", "هلا، 25,000 د.ع؟");
    expect(link.startsWith("https://wa.me/9647701234567?text=")).toBe(true);
    expect(decodeURIComponent(link.split("?text=")[1])).toBe("هلا، 25,000 د.ع؟");
  });
});

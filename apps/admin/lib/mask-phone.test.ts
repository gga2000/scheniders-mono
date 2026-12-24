import { describe, expect, it } from "vitest";
import { maskPhone } from "./mask-phone";

describe("maskPhone", () => {
  it.each(["07701234412", "+964 770 123 4412", "009647701234412", "7701234412", "\u0660\u0667\u0667\u0660\u0661\u0662\u0663\u0664\u0664\u0661\u0662"])(
    "half hides %s however it was written",
    (phone) => expect(maskPhone(phone)).toBe("0770 ••• 4412"),
  );

  it("hides a short number whole, and keeps nothing as nothing", () => {
    expect(maskPhone("1234567")).toBe("•••");
    expect(maskPhone("no phone")).toBe("•••");
    expect(maskPhone("  ")).toBeNull();
    expect(maskPhone(null)).toBeNull();
  });
});

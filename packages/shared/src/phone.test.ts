import { describe, it, expect } from "vitest";
import {
  normalizeIraqiMobile,
  isValidIraqiMobile,
  formatIraqiPhoneDisplay,
  internationalPhoneDigits,
  maskIraqiMobile,
  isPlausiblePhone,
  firstPlausiblePhone,
  maskIraqiMobileLastTwo,
} from "./phone";

describe("normalizeIraqiMobile (EC23)", () => {
  it("accepts the local 07XXXXXXXXX form", () => {
    expect(normalizeIraqiMobile("07701234567")).toBe("07701234567");
    expect(normalizeIraqiMobile("0770 123 4567")).toBe("07701234567");
    expect(normalizeIraqiMobile("0770-123-4567")).toBe("07701234567");
  });

  it("strips the +964 / 00964 country code and re-adds the national 0", () => {
    expect(normalizeIraqiMobile("+964 770 123 4567")).toBe("07701234567");
    expect(normalizeIraqiMobile("00964 7701234567")).toBe("07701234567");
    expect(normalizeIraqiMobile("9647701234567")).toBe("07701234567");
  });

  it("accepts the bare national significant number (no leading 0)", () => {
    expect(normalizeIraqiMobile("7701234567")).toBe("07701234567");
  });

  it("rejects placeholders, landlines, and malformed input", () => {
    expect(normalizeIraqiMobile("0000000000")).toBeNull(); // placeholder
    expect(normalizeIraqiMobile("123456789")).toBeNull(); // wrong prefix
    expect(normalizeIraqiMobile("0123456789")).toBeNull(); // not a 7-prefix mobile
    expect(normalizeIraqiMobile("077012345")).toBeNull(); // too short
    expect(normalizeIraqiMobile("077012345678")).toBeNull(); // too long
    expect(normalizeIraqiMobile("")).toBeNull();
    expect(normalizeIraqiMobile(null)).toBeNull();
    expect(normalizeIraqiMobile("not a phone")).toBeNull();
  });
});

describe("isValidIraqiMobile", () => {
  it("mirrors normalizeIraqiMobile's verdict", () => {
    expect(isValidIraqiMobile("07701234567")).toBe(true);
    expect(isValidIraqiMobile("+9647701234567")).toBe(true);
    expect(isValidIraqiMobile("0000000000")).toBe(false);
    expect(isValidIraqiMobile(undefined)).toBe(false);
  });
});

describe("formatIraqiPhoneDisplay", () => {
  it("groups a normalised Iraqi mobile as 07XX XXX XXXX", () => {
    expect(formatIraqiPhoneDisplay("07779703832")).toBe("0777 970 3832");
    expect(formatIraqiPhoneDisplay("+9647779703832")).toBe("0777 970 3832");
    expect(formatIraqiPhoneDisplay("00964 777 970 3832")).toBe("0777 970 3832");
    expect(formatIraqiPhoneDisplay("0777-970-3832")).toBe("0777 970 3832");
  });

  it("leaves non-mobile numbers untouched (trimmed)", () => {
    expect(formatIraqiPhoneDisplay(" 01 234 5678 ")).toBe("01 234 5678");
    expect(formatIraqiPhoneDisplay("+1 555 0100")).toBe("+1 555 0100");
  });
});

describe("internationalPhoneDigits", () => {
  it("puts 964 in front of a local mobile or landline, and keeps an international one", () => {
    expect(internationalPhoneDigits("0780 123 4567")).toBe("9647801234567");
    expect(internationalPhoneDigits("01 555 1234")).toBe("96415551234");
    expect(internationalPhoneDigits("+964 780 123 4567")).toBe("9647801234567");
    expect(internationalPhoneDigits("00964 1 555 1234")).toBe("96415551234");
    expect(internationalPhoneDigits("+44 20 7946 0958")).toBe("442079460958");
  });
});

describe("maskIraqiMobile", () => {
  it("keeps the operator prefix and the last four digits and hides the middle three", () => {
    expect(maskIraqiMobile("07701234567")).toBe("0770 ••• 4567");
    expect(maskIraqiMobile("+964 770 123 4567")).toBe("0770 ••• 4567");
    expect(maskIraqiMobile("00964-770-123-4567")).toBe("0770 ••• 4567");
  });

  it("returns null for anything that is not an Iraqi mobile", () => {
    expect(maskIraqiMobile("")).toBeNull();
    expect(maskIraqiMobile(null)).toBeNull();
    expect(maskIraqiMobile(undefined)).toBeNull();
    expect(maskIraqiMobile("0612345678")).toBeNull();
  });
});

describe("maskIraqiMobileLastTwo (TI-R3-04)", () => {
  it("shows only the last two digits, under the 07 every Iraqi mobile has", () => {
    expect(maskIraqiMobileLastTwo("07701234567")).toBe("07•• ••• ••67");
    expect(maskIraqiMobileLastTwo("+964 770 123 4567")).toBe("07•• ••• ••67");
    expect(maskIraqiMobileLastTwo("٠٧٧٠١٢٣٤٥٦٧")).toBe("07•• ••• ••67");
  });

  it("gives away no other digit of the number", () => {
    const shown = maskIraqiMobileLastTwo("07801234599") ?? "";
    expect(shown.replace(/\D/g, "")).toBe("0799");
    expect(shown).not.toContain("78");
  });

  it("returns null for anything that is not an Iraqi mobile", () => {
    expect(maskIraqiMobileLastTwo("")).toBeNull();
    expect(maskIraqiMobileLastTwo(null)).toBeNull();
    expect(maskIraqiMobileLastTwo("0612345678")).toBeNull();
  });
});

describe("normalizeIraqiMobile: digits in any script", () => {
  it("folds Arabic-Indic and Persian digits", () => {
    expect(normalizeIraqiMobile("٠٧٧٠١٢٣٤٥٦٧")).toBe("07701234567");
    expect(normalizeIraqiMobile("+۹۶۴ ۷۷۰ ۱۲۳ ۴۵۶۷")).toBe("07701234567");
  });
});

describe("isPlausiblePhone", () => {
  it("accepts a number a shopper can reach, mobile, landline or foreign", () => {
    expect(isPlausiblePhone("07712345678")).toBe(true);
    expect(isPlausiblePhone("+964 (780) 123-4567")).toBe(true);
    expect(isPlausiblePhone("01 555 1234")).toBe(true);
    expect(isPlausiblePhone("+44 20 7946 0958")).toBe(true);
  });

  it("rejects blank, too-short and placeholder numbers", () => {
    expect(isPlausiblePhone(undefined)).toBe(false);
    expect(isPlausiblePhone(null)).toBe(false);
    expect(isPlausiblePhone("  ")).toBe(false);
    expect(isPlausiblePhone("+9647")).toBe(false);
    // A run of six or more identical digits is a seed, not a shop's number.
    expect(isPlausiblePhone("07700000000")).toBe(false);
    expect(isPlausiblePhone("0770000000")).toBe(false);
  });
});

describe("firstPlausiblePhone", () => {
  it("is the first number a shopper can reach, so a placeholder ahead of a real one does not hide it", () => {
    expect(firstPlausiblePhone("07700000000", "", null, "07712345678", "07901112233")).toBe("07712345678");
    expect(firstPlausiblePhone(undefined, "07901112233")).toBe("07901112233");
  });

  it("is null when none is", () => {
    expect(firstPlausiblePhone()).toBeNull();
    expect(firstPlausiblePhone("07700000000", " ", undefined)).toBeNull();
  });
});

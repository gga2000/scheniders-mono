import { describe, expect, it } from "vitest";
import { primeMerchantKey } from "./prime-merchant-key";

/** The key as UTF-8 hex: what public.prime_merchant_key answered for each login. */
const hex = (s: string): string => [...new TextEncoder().encode(s)].map((b) => b.toString(16).padStart(2, "0")).join("");

describe("primeMerchantKey", () => {
    it.each([
        ["07701234567", "07701234567"],
        ["+964 770 123 4567", "07701234567"],
        ["9647701234567", "07701234567"],
        ["009647701234567", "07701234567"],
        ["7701234567", "07701234567"],
        [" AA10002000 ", "aa10002000"],
    ])("%s → %s (the same as the database's prime_merchant_key)", (login, key) => {
        expect(primeMerchantKey(login)).toBe(key);
    });

    // Each answer is the database's, byte for byte: encode(convert_to(public.prime_merchant_key(login), 'UTF8'), 'hex')
    // on the live project (ICU en-US) on 29 Nov 2026. The local C-locale server gave the same for all but the two marked.
    it.each([
        ["a leading tab on an email login", "\tShop@Mail.com", "0973686f70406d61696c2e636f6d"],
        ["a trailing tab", "Shop@Mail.com\t", "73686f70406d61696c2e636f6d09"],
        ["a leading line feed", "\nShop@Mail.com", "0a73686f70406d61696c2e636f6d"],
        ["a trailing line feed", "Shop@Mail.com\n", "73686f70406d61696c2e636f6d0a"],
        ["a leading no-break space", " Shop@Mail.com", "c2a073686f70406d61696c2e636f6d"],
        ["a trailing no-break space", "Shop@Mail.com ", "73686f70406d61696c2e636f6dc2a0"],
        ["a leading byte order mark", "﻿Shop@Mail.com", "efbbbf73686f70406d61696c2e636f6d"],
        ["a trailing byte order mark", "Shop@Mail.com﻿", "73686f70406d61696c2e636f6defbbbf"],
        ["U+FEFF inside a phone: not a phone", "0780﻿1234567", "30373830efbbbf31323334353637"],
        ["a tab inside a phone", "0780\t1234567", "3037383031323334353637"],
        ["a space and a tab around a phone", " \t0780 123 4567 ", "3037383031323334353637"],
        ["an ideographic space inside a phone", "0780　1234567", "3037383031323334353637"],
        ["a no-break space inside a phone (live; local keeps it)", "0780 1234567", "3037383031323334353637"],
        ["a narrow no-break space inside a phone (live; local keeps it)", "0780 1234567", "3037383031323334353637"],
    ])("%s", (_case, login, key) => {
        expect(hex(primeMerchantKey(login))).toBe(key);
    });
});

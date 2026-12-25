import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PHONE_ROUTES, PHONE_SEGMENT, appPath, phoneRewrites } from "./phone-route";

const AGENTS = {
    android: "Mozilla/5.0 (Linux; Android 14; SM-A155F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
    iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
    androidTablet: "Mozilla/5.0 (Linux; Android 14; SM-X200) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    oldIpad: "Mozilla/5.0 (iPad; CPU OS 12_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/12.1.2 Mobile/15E148 Safari/604.1",
    ipad: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
    windows: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};

/** The page a visit to `path` gets, by Next's rule: every `has` matches the whole header, no `missing` does. */
function served(path: string, agent: string): string {
    const says = (value: string) => new RegExp(`^${value}$`).test(agent);
    const address = (source: string) => new RegExp(`^${source.replace(/:\w+(\([^)]+\))?/g, (_, own?: string) => own ?? "[^/]+")}$`);
    const rule = phoneRewrites().find(({ source, has, missing }) => address(source).test(path) && has.every(({ value }) => says(value)) && !missing.some(({ value }) => says(value)));
    return rule?.destination ?? path;
}

describe("the phone app's own pages", () => {
    it("are served to phones, and to nobody else", () => {
        expect(served("/orders", AGENTS.android)).toBe("/phone/orders");
        expect(served("/orders", AGENTS.iphone)).toBe("/phone/orders");
        for (const agent of [AGENTS.androidTablet, AGENTS.oldIpad, AGENTS.ipad, AGENTS.windows]) expect(served("/orders", agent)).toBe("/orders");
        expect(served("/settings", AGENTS.android)).toBe("/settings");
        expect(served("/products/6f1c/edit", AGENTS.android)).toBe("/phone/products/:id/edit");
        expect(served("/customers/7701234567", AGENTS.android)).toBe("/phone/customers/:phone");
        // A page of its own beside the customers' addresses, not a customer.
        expect(served("/customers/win-back", AGENTS.android)).toBe("/customers/win-back");
    });

    it("are the folders in app/phone, one for each address", () => {
        const folders = readdirSync(join(__dirname, "../app", PHONE_SEGMENT), { recursive: true, encoding: "utf8" })
            .filter((file) => /(^|\/)page\.tsx$/.test(file))
            .map((file) => `/${file.replace(/\/?page\.tsx$/, "")}`);
        expect(folders.sort()).toEqual([...PHONE_ROUTES].sort());
    });

    it("never show their folder in an address", () => {
        expect(appPath("/phone/orders")).toBe("/orders");
        expect(appPath("/orders")).toBe("/orders");
        expect(appPath("/phonebook")).toBe("/phonebook");
        expect(appPath(null)).toBe("");
    });
});

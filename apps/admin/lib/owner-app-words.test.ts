import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { OWNER_APP } from "./owner-app-words";

/*
 * On 25 Dec 2026 the set-up call told owners to press "New product" and "Edit
 * store", and the owner app has neither: its buttons say "Add Product" and
 * "Store Editor". Each name is read here from where the owner app keeps it.
 */

const read = (file: string) => readFileSync(join(__dirname, "../../platform/lib", file), "utf8");
const words = { en: read("i18n-en.ts"), ar: read("i18n-ar.ts") };
const editor = read("editor-i18n.ts");

const IN_APP: Partial<Record<keyof typeof OWNER_APP, string>> = {
  products: "nav.products",
  addProduct: "products.addProduct",
  store: "nav.store",
  storeEditor: "nav.storeEditor",
  prime: "nav.prime",
  settings: "nav.settings",
  planAndWallet: "settings.nav.subscription",
};
const IN_EDITOR: Partial<Record<keyof typeof OWNER_APP, string>> = {
  brand: "setting_brand_kit",
  deliveryFees: "setting_shipping",
  publish: "button",
};

describe("what staff tell an owner to press", () => {
  it.each(Object.keys(OWNER_APP) as (keyof typeof OWNER_APP)[])("%s is what the owner's screen says", (name) => {
    const { en, ar } = OWNER_APP[name];
    const [appKey, editorKey] = [IN_APP[name], IN_EDITOR[name]];
    if (appKey) {
      expect(words.en).toContain(`"${appKey}": "${en}"`);
      expect(words.ar).toContain(`"${appKey}": "${ar}"`);
    } else {
      expect(editor).toContain(`${editorKey}: { en: "${en}", ar: "${ar}"`);
    }
  });
});

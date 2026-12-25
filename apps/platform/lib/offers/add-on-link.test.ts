import { expect, it } from "vitest";
import { addOnFromSearch, addOnHref } from "./add-on-link";

const known = new Set(["a", "b", "c"]);
const read = (href: string) => addOnFromSearch(new URL(href, "https://x.test").search, known);

it("reads back the add-on it wrote", () => {
    const start = { offerId: "a", withIds: ["b", "c"], price: 1000 };
    expect(read(addOnHref(start))).toEqual(start);
    expect(read(addOnHref({ offerId: "a", withIds: ["b"] }))).toEqual({ offerId: "a", withIds: ["b"] });
});

it("ignores what the shop does not have", () => {
    expect(read("/offers")).toBeNull();
    expect(read("/offers?new=form&offer=zz&with=b")).toBeNull();
    expect(read("/offers?new=form&offer=a&with=zz")).toBeNull();
    expect(read("/offers?new=form&offer=a&with=a,b&price=-5")).toEqual({ offerId: "a", withIds: ["b"] });
});

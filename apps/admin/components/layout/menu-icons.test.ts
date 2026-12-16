import { describe, expect, it } from "vitest";
import { MENU, MY_WORK_SECTION, SETTINGS_SECTION } from "@/lib/admin-menu";
import { PAGE_ICONS } from "./menu-icons";

describe("the folded menu's page icons", () => {
  const links = [...MENU, MY_WORK_SECTION, SETTINGS_SECTION].flatMap((section) => section.links);

  it("gives every page under a place an icon", () => {
    const missing = links.filter((link) => !PAGE_ICONS[link.href]).map((link) => link.href);
    expect(missing).toEqual([]);
  });

  it("keeps no icon for a page that left the menu", () => {
    const onMenu = new Set(links.map((link) => link.href));
    expect(Object.keys(PAGE_ICONS).filter((href) => !onMenu.has(href))).toEqual([]);
  });
});

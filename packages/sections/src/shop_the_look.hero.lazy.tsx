"use client";

// shop_the_look's "hero" layout (the Showroom room), loaded only on a page
// that shows it: the store routes reach every section through the
// registry, so a static import here would put this code in every page's
// first download. Tests import the .client module itself (vitest alias).
import dynamic from "next/dynamic";

export const RoomHero = dynamic(() => import("./shop_the_look.hero.client").then((m) => m.RoomHero));

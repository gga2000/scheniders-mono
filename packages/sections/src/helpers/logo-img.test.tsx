// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LogoImg } from "./logo-img";

const logo = (src: string) => {
  const img = render(<LogoImg src={src} className="h-7 w-7" />).container.querySelector("img");
  if (!img) throw new Error("no logo");
  return img;
};

describe("LogoImg", () => {
  it("asks for one small copy and carries no srcset, so an unshown header can be let go", () => {
    const img = logo("https://sduvpgqwhxragxtxztur.supabase.co/storage/v1/object/public/tenant-assets/logo.png");
    expect(img.hasAttribute("srcset")).toBe(false);
    expect(img.getAttribute("src")).toMatch(/^\/_next\/image\?.*w=128/);
  });

  it("shows a logo on another host as it is", () => {
    const img = logo("https://example.com/logo.png");
    expect(img.getAttribute("src")).toBe("https://example.com/logo.png");
  });
});

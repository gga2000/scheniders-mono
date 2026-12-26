// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readCustomerMemory, writeCustomerMemory } from "./customer-memory";
import { forgetCustomer } from "./forget-customer";

const TENANT = "77777777-7777-4777-8777-777777777777";
const post = vi.fn<typeof fetch>();

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("fetch", post);
  writeCustomerMemory(TENANT, { customer_name: "زينب علي", phone: "07701234567", governorate_code: "BG", address_details: "الكرادة" });
});
afterEach(() => vi.unstubAllGlobals());

it("forgets on the phone and asks the store to", async () => {
  post.mockResolvedValue(new Response(null, { status: 204 }));
  expect(await forgetCustomer(TENANT)).toBe(true);
  expect(readCustomerMemory(TENANT)).toBeNull();
  expect(post.mock.calls[0][0]).toBe("/api/forget-me");
  expect(JSON.parse(String(post.mock.calls[0][1]?.body))).toEqual({ tenant_id: TENANT });
});

it("never says it forgot when the store still knows them", async () => {
  post.mockResolvedValueOnce(new Response(null, { status: 500 })).mockRejectedValueOnce(new TypeError("offline"));
  expect(await forgetCustomer(TENANT)).toBe(false);
  expect(await forgetCustomer(TENANT)).toBe(false);
});

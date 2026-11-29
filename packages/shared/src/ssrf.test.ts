import { describe, it, expect } from "vitest";
import { isPrivateAddress } from "./ssrf";

describe("isPrivateAddress", () => {
    it("blocks IPv4 loopback / private / link-local ranges", () => {
        expect(isPrivateAddress("127.0.0.1")).toBe(true); // loopback
        expect(isPrivateAddress("127.255.255.255")).toBe(true);
        expect(isPrivateAddress("10.0.0.1")).toBe(true); // 10/8
        expect(isPrivateAddress("10.255.255.255")).toBe(true);
        expect(isPrivateAddress("172.16.0.1")).toBe(true); // 172.16/12
        expect(isPrivateAddress("172.31.255.255")).toBe(true);
        expect(isPrivateAddress("192.168.0.1")).toBe(true); // 192.168/16
        expect(isPrivateAddress("169.254.1.1")).toBe(true); // link-local
        expect(isPrivateAddress("0.0.0.0")).toBe(true); // unspecified / 0/8
        expect(isPrivateAddress("100.64.0.1")).toBe(true); // CGNAT
    });

    it("allows public IPv4 addresses", () => {
        expect(isPrivateAddress("8.8.8.8")).toBe(false);
        expect(isPrivateAddress("1.1.1.1")).toBe(false);
        expect(isPrivateAddress("172.32.0.1")).toBe(false); // just outside 172.16/12
        expect(isPrivateAddress("172.15.255.255")).toBe(false); // just below
        expect(isPrivateAddress("93.184.216.34")).toBe(false); // example.com
    });

    it("blocks IPv6 loopback / unique-local / link-local", () => {
        expect(isPrivateAddress("::1")).toBe(true); // loopback
        expect(isPrivateAddress("::")).toBe(true); // unspecified
        expect(isPrivateAddress("fc00::1")).toBe(true); // unique-local
        expect(isPrivateAddress("fd12:3456::1")).toBe(true); // unique-local
        expect(isPrivateAddress("fe80::1")).toBe(true); // link-local
    });

    it("blocks IPv4-mapped IPv6 forms of private addresses", () => {
        expect(isPrivateAddress("::ffff:127.0.0.1")).toBe(true);
        expect(isPrivateAddress("::ffff:10.0.0.1")).toBe(true);
        expect(isPrivateAddress("::ffff:192.168.1.1")).toBe(true);
        // Hex-encoded ::ffff:7f00:1 == 127.0.0.1
        expect(isPrivateAddress("::ffff:7f00:1")).toBe(true);
    });

    it("blocks IPv6 transitional/embedded forms of private addresses", () => {
        expect(isPrivateAddress("2002:7f00:1::")).toBe(true);      // 6to4 of 127.0.0.1
        expect(isPrivateAddress("2002:c0a8:101::")).toBe(true);    // 6to4 of 192.168.1.1
        expect(isPrivateAddress("64:ff9b::7f00:1")).toBe(true);    // NAT64 of 127.0.0.1 (hex)
        expect(isPrivateAddress("64:ff9b::127.0.0.1")).toBe(true); // NAT64 of 127.0.0.1 (dotted)
        expect(isPrivateAddress("fec0::1")).toBe(true);            // deprecated site-local
    });

    it("allows public IPv6 addresses (incl. public transitional forms)", () => {
        expect(isPrivateAddress("2001:4860:4860::8888")).toBe(false); // Google DNS
        expect(isPrivateAddress("::ffff:8.8.8.8")).toBe(false);
        expect(isPrivateAddress("2002:808:808::")).toBe(false);       // 6to4 of 8.8.8.8
        expect(isPrivateAddress("64:ff9b::8.8.8.8")).toBe(false);     // NAT64 of 8.8.8.8
    });

    it("blocks the ranges an audit on 29 Nov 2026 found let through", () => {
        expect(isPrivateAddress("::7f00:1")).toBe(true); // what the URL parser makes of [::127.0.0.1]
        expect(isPrivateAddress("::127.0.0.1")).toBe(true); // IPv4-compatible, deprecated
        expect(isPrivateAddress("192.0.0.192")).toBe(true); // IETF block, a metadata address on some clouds
        expect(isPrivateAddress("198.18.0.1")).toBe(true); // benchmarking
        expect(isPrivateAddress("192.0.2.1")).toBe(true); // documentation
        expect(isPrivateAddress("224.0.0.1")).toBe(true); // multicast
        expect(isPrivateAddress("240.0.0.1")).toBe(true); // reserved
        expect(isPrivateAddress("255.255.255.255")).toBe(true); // broadcast
        expect(isPrivateAddress("64:ff9b:1::a00:1")).toBe(true); // local-use NAT64
        expect(isPrivateAddress("2001:0:4136:e378::1")).toBe(true); // Teredo
        expect(isPrivateAddress("2001:db8::1")).toBe(true); // documentation
        expect(isPrivateAddress("ff02::1")).toBe(true); // multicast
        expect(isPrivateAddress("100::1")).toBe(true); // discard-only
        expect(isPrivateAddress("fe80::1%eth0")).toBe(true); // link-local with a zone
    });

    it("still allows public addresses next to the new blocks", () => {
        expect(isPrivateAddress("198.20.0.1")).toBe(false);
        expect(isPrivateAddress("192.0.3.1")).toBe(false);
        expect(isPrivateAddress("223.255.255.255")).toBe(false);
        expect(isPrivateAddress("2a00:1450:4001:82a::200e")).toBe(false);
        expect(isPrivateAddress("2606:4700:4700::1111")).toBe(false);
    });

    it("returns false for non-IP-literal input (named hosts resolved separately)", () => {
        expect(isPrivateAddress("example.com")).toBe(false);
        expect(isPrivateAddress("")).toBe(false);
        expect(isPrivateAddress("not-an-ip")).toBe(false);
    });
});

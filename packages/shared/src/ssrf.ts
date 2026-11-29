// packages/shared/src/ssrf.ts
//
// Pure SSRF-guard helpers for every server fetch of an outside link (chat
// link previews, the console's product image import). Kept dependency-free
// (only node:net) so they are unit-testable on their own.

import net from "node:net";

/** Parse a dotted-quad IPv4 string into its four octets, or null. */
function parseIpv4(ip: string): [number, number, number, number] | null {
    const parts = ip.split(".");
    if (parts.length !== 4) return null;
    const octets: number[] = [];
    for (const part of parts) {
        if (!/^\d{1,3}$/.test(part)) return null;
        const n = Number(part);
        if (n > 255) return null;
        octets.push(n);
    }
    return octets as [number, number, number, number];
}

/**
 * True if the dotted-quad is anything but a public unicast address: loopback,
 * private, link-local, shared (CGNAT), the IETF and documentation blocks,
 * benchmarking, multicast and reserved.
 */
function isPrivateIpv4(ip: string): boolean {
    const o = parseIpv4(ip);
    if (!o) return false;
    return isPrivateOctets(o);
}

function isPrivateOctets([a, b, c]: readonly number[]): boolean {
    // 0.0.0.0/8       — "this network" / unspecified
    if (a === 0) return true;
    // 127.0.0.0/8     — loopback
    if (a === 127) return true;
    // 10.0.0.0/8      — private
    if (a === 10) return true;
    // 172.16.0.0/12   — private
    if (a === 172 && b >= 16 && b <= 31) return true;
    // 192.168.0.0/16  — private
    if (a === 192 && b === 168) return true;
    // 169.254.0.0/16  — link-local (cloud metadata lives here)
    if (a === 169 && b === 254) return true;
    // 100.64.0.0/10   — carrier-grade NAT (treat as private)
    if (a === 100 && b >= 64 && b <= 127) return true;
    // 192.0.0.0/24    — IETF protocol assignments (192.0.0.192 is a metadata address on some clouds)
    if (a === 192 && b === 0 && c === 0) return true;
    // 192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24 — documentation
    if ((a === 192 && b === 0 && c === 2) || (a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113)) return true;
    // 198.18.0.0/15   — benchmarking
    if (a === 198 && (b === 18 || b === 19)) return true;
    // 224.0.0.0/4 multicast, 240.0.0.0/4 reserved and 255.255.255.255 broadcast
    if (a >= 224) return true;
    return false;
}

/**
 * The 16 bytes of an IPv6 literal (net.isIP already said it is one), with any
 * zone id ("%eth0") dropped and a dotted IPv4 tail folded in.
 */
function ipv6Bytes(ip: string): number[] {
    let text = ip.toLowerCase();
    const zone = text.indexOf("%");
    if (zone !== -1) text = text.slice(0, zone);
    const groups = (part: string): number[] => {
        if (part === "") return [];
        return part.split(":").flatMap((group) => {
            const v4 = parseIpv4(group);
            if (v4) return [(v4[0] << 8) | v4[1], (v4[2] << 8) | v4[3]];
            return [parseInt(group, 16)];
        });
    };
    const [head, tail] = text.includes("::") ? text.split("::") : [text, undefined];
    const left = groups(head);
    const right = tail === undefined ? [] : groups(tail);
    const hextets = [...left, ...Array(8 - left.length - right.length).fill(0), ...right];
    return hextets.flatMap((h) => [(h >> 8) & 0xff, h & 0xff]);
}

/**
 * True if the given IP literal (v4 or v6, as returned by dns.lookup or parsed
 * from the host) is not a public unicast address.
 *
 * IPv6 is checked by allow-list: only global unicast (2000::/3) passes, minus
 * Teredo, documentation and ORCHID blocks, so a form nobody listed (an
 * IPv4-compatible ::7f00:1, multicast, a new reserved block) is refused rather
 * than let through. Forms that carry an IPv4 address (mapped ::ffff:a.b.c.d,
 * 6to4 2002::/16, NAT64 64:ff9b::/96) are judged by that address.
 *
 * Non-IP-literal input returns false (the caller is responsible for resolving
 * named hosts via DNS first and re-checking each resolved address).
 */
export function isPrivateAddress(ip: string): boolean {
    const family = net.isIP(ip);
    if (family === 4) return isPrivateIpv4(ip);
    if (family !== 6) return false;

    const b = ipv6Bytes(ip);
    const zeros = (from: number, to: number) => b.slice(from, to).every((x) => x === 0);

    // IPv4-mapped ::ffff:a.b.c.d
    if (zeros(0, 10) && b[10] === 0xff && b[11] === 0xff) return isPrivateOctets(b.slice(12));
    // NAT64 well-known prefix 64:ff9b::/96
    if (b[0] === 0x00 && b[1] === 0x64 && b[2] === 0xff && b[3] === 0x9b && zeros(4, 12)) return isPrivateOctets(b.slice(12));
    // 6to4 2002::/16 embeds an IPv4 in bytes 2-5.
    if (b[0] === 0x20 && b[1] === 0x02) return isPrivateOctets(b.slice(2, 6));

    // Everything else must be global unicast, 2000::/3 (covers ::, ::1, the
    // IPv4-compatible ::a.b.c.d, unique-local fc00::/7, link-local fe80::/10,
    // multicast ff00::/8 and the local-use NAT64 64:ff9b:1::/48).
    if ((b[0] & 0xe0) !== 0x20) return true;
    // 2001::/32 Teredo (tunnels to an IPv4 inside), 2001:db8::/32 documentation.
    if (b[0] === 0x20 && b[1] === 0x01 && ((b[2] === 0x00 && b[3] === 0x00) || (b[2] === 0x0d && b[3] === 0xb8))) return true;
    // 2001:10::/28 and 2001:20::/28 ORCHID.
    if (b[0] === 0x20 && b[1] === 0x01 && b[2] === 0x00 && (b[3] & 0xf0) >= 0x10 && (b[3] & 0xf0) <= 0x20) return true;
    return false;
}

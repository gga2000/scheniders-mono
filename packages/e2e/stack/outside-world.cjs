// Loaded into the apps' servers by apps.sh start. Two things a test machine
// does not have: Vercel around the app, and permission to call anyone, for the
// servers or for the pages they send.
//
// 1. Vercel's request context, which its bot check reads. The verdict itself
//    comes from the gateway (Caddyfile, /bot-protection).
// 2. No server call leaves this machine: a courier, WhatsApp, ads, AI or
//    picture address is refused as if the line were down. Refused at the
//    socket, which fetch, http, https and the image resizer all end in.
// 3. No page calls out either, whichever browser opens it. The browser tests
//    refuse outside addresses themselves (src/test.ts), but a page opened by
//    hand or by a script of one's own does not, and a shop copied from live
//    brings its real ad pixels along: on 25 Dec 2026 test visits and test
//    orders were counted in a merchant's ad account that way.
const http = require("node:http");
const net = require("node:net");

const HERE = /^(localhost|127\.\d+\.\d+\.\d+|::1|.+\.localhost)$/;

globalThis[Symbol.for("@vercel/request-context")] = {
    get: () => ({ headers: { "x-vercel-oidc-token": "e2e", "x-is-human": "{}" }, url: "", mutateResponseHeadersBeforeFlush: () => {} }),
};

const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
    // Called as connect(options), connect(port, host), connect(path) or, by net itself, connect([options, callback]).
    const first = Array.isArray(args[0]) ? args[0][0] : args[0];
    const target = typeof first === "object" ? first : { port: first, host: typeof args[1] === "string" ? args[1] : undefined };
    const host = target.host ?? "localhost";
    if (target.path || HERE.test(host)) return connect.apply(this, args);
    process.nextTick(() => this.destroy(new Error(`e2e: no calls to ${host}`)));
    return this;
};

const ONLY_HERE = `default-src 'self' ${["localhost", "*.localhost", "127.0.0.1"].flatMap((host) => [`http://${host}:*`, `ws://${host}:*`]).join(" ")} data: blob: 'unsafe-inline' 'unsafe-eval'`;

const writeHead = http.ServerResponse.prototype.writeHead;
http.ServerResponse.prototype.writeHead = function (...args) {
    // Beside the app's own policy, not in place of it: a browser obeys both.
    if (!this.headersSent) this.appendHeader("Content-Security-Policy", ONLY_HERE);
    return writeHead.apply(this, args);
};

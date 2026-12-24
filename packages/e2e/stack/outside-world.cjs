// Loaded into the apps' servers by apps.sh start. Two things a test machine
// does not have: Vercel around the app, and permission to call anyone.
//
// 1. Vercel's request context, which its bot check reads. The verdict itself
//    comes from the gateway (Caddyfile, /bot-protection).
// 2. No server call leaves this machine: a courier, WhatsApp, ads or AI
//    address is refused as if the line were down.
const HERE = /^(localhost|127\.0\.0\.1|\[::1\]|.+\.localhost)$/;

globalThis[Symbol.for("@vercel/request-context")] = {
    get: () => ({ headers: { "x-vercel-oidc-token": "e2e", "x-is-human": "{}" }, url: "", mutateResponseHeadersBeforeFlush: () => {} }),
};

const realFetch = globalThis.fetch;
globalThis.fetch = function fetch(input, init) {
    const { hostname } = new URL(input instanceof Request ? input.url : String(input));
    if (!HERE.test(hostname)) return Promise.reject(new TypeError(`e2e: no calls to ${hostname}`));
    return realFetch(input, init);
};

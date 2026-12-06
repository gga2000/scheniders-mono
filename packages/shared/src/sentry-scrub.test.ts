import { describe, expect, it } from "vitest";
import {
    baseSentryOptions,
    isSensitiveKey,
    redactText,
    SENTRY_DENY_URLS,
    SENTRY_IGNORE_ERRORS,
    scrubSentryEvent,
    scrubSentryLog,
    scrubValue,
    STORE_CHECKOUT_TRANSACTION,
    traceSampler,
} from "./sentry-scrub";

describe("redactText", () => {
    it.each([
        "07701234567",
        "0770 123 4567",
        "0770-123-4567",
        "7701234567",
        "+9647701234567",
        "+964 770 123 4567",
        "009647801234567",
        "9647501234567",
        "07001234567",
        "07101234567",
        "0720 123 4567",
        "+9647201234567",
    ])("redacts the Iraqi mobile %s", (phone) => {
        expect(redactText(`customer ${phone} called`)).toBe("customer [phone] called");
    });

    it("redacts phones inside a Supabase REST filter URL", () => {
        expect(redactText("/rest/v1/customers?phone=eq.07801234567&select=id")).toBe(
            "/rest/v1/customers?phone=eq.[phone]&select=id",
        );
    });

    it("redacts emails", () => {
        expect(redactText("sent to someone.name+x@gmail.com ok")).toBe("sent to [email] ok");
    });

    it.each([
        ["/external/merchant-shops/merchant_q", "/external/merchant-shops/[merchant]"],
        ["GET https://prime.example/external/merchant-shops/Merchant%20Q?x=1", "GET https://prime.example/external/merchant-shops/[merchant]?x=1"],
        ["/external/merchant-payment-receipts/merchant_q/0/50", "/external/merchant-payment-receipts/[merchant]/0/50"],
        ["/external/merchant-cases-in-payment-receipt/%2B9647701234567/812", "/external/merchant-cases-in-payment-receipt/[merchant]/812"],
        ["/external/merchant-shops/07101234567", "/external/merchant-shops/[merchant]"],
    ])("redacts the Prime login in %s", (text, redacted) => {
        expect(redactText(text)).toBe(redacted);
    });

    it.each([
        [
            "GET https://prime.example/external/list-tickets/ALL/0/50?merchant-login-id=merchant_q&sort-type=desc",
            "GET https://prime.example/external/list-tickets/ALL/0/50?merchant-login-id=[merchant]&sort-type=desc",
        ],
        ["/external/list-tickets/ALL/0/50?sort-type=desc&merchant-login-id=Merchant%20Q", "/external/list-tickets/ALL/0/50?sort-type=desc&merchant-login-id=[merchant]"],
        ["?merchant-login-id=merchant_q&sort-type=desc", "?merchant-login-id=[merchant]&sort-type=desc"],
        ["merchant-login-id=merchant_q&sort-type=desc", "merchant-login-id=[merchant]&sort-type=desc"],
        ["failed: /x?MERCHANT-LOGIN-ID=merchant_q#top", "failed: /x?MERCHANT-LOGIN-ID=[merchant]#top"],
    ])("redacts the Prime login in the ticket list query %s", (text, redacted) => {
        expect(redactText(text)).toBe(redacted);
    });

    it("keeps a query parameter that only ends in merchant-login-id", () => {
        const text = "/x?old-merchant-login-id=merchant_q";
        expect(redactText(text)).toBe(text);
    });

    it("keeps Prime paths that name no merchant", () => {
        const text = "/external/merchants /external/case-history/52399154 /external/create-merchant";
        expect(redactText(text)).toBe(text);
    });

    it("keeps order numbers, Prime case ids, merchant codes and UUIDs", () => {
        const text = "order 4261102017 case 52399154 shop #100095 tenant b5c4f2d4-834f-4af4-822d-9b9826a8f45a";
        expect(redactText(text)).toBe(text);
    });
});

describe("isSensitiveKey", () => {
    it.each(["name", "customer_name", "customerName", "CUSTOMER-PHONE", "phone_number", "address", "shipping_address", "landmark", "nearest_point", "email", "notes", "accessToken", "api_key", "Authorization", "cookie", "ip_address"])(
        "flags %s",
        (key) => expect(isSensitiveKey(key)).toBe(true),
    );

    it.each(["pathname", "hostname", "tenant_id", "order_id", "status", "job", "step", "governorate", "total"])(
        "keeps %s",
        (key) => expect(isSensitiveKey(key)).toBe(false),
    );
});

describe("scrubValue", () => {
    it("blanks personal fields at any depth and keeps the rest", () => {
        const order = {
            order_id: "4261102017",
            total: 36000,
            customer: { full_name: "علي حسن", phone: "07701234567", city: "Kut" },
            items: [{ title: "Envoy", note: "اتصل قبل" }],
        };
        expect(scrubValue(order)).toEqual({
            order_id: "4261102017",
            total: 36000,
            customer: { full_name: "[redacted]", phone: "[redacted]", city: "Kut" },
            items: [{ title: "Envoy", note: "[redacted]" }],
        });
    });

    it("does not mutate its input", () => {
        const input = { phone: "07701234567" };
        scrubValue(input);
        expect(input.phone).toBe("07701234567");
    });
});

describe("scrubSentryEvent", () => {
    it("drops request bodies, cookies and unsafe headers", () => {
        const event = scrubSentryEvent({
            request: {
                url: "https://shop.scheniders.com/checkout?phone=07701234567",
                data: { name: "x", phone: "07701234567" },
                cookies: { sb: "secret" },
                headers: { "user-agent": "Mozilla", authorization: "Bearer abc", cookie: "sb=1", "upstash-signature": "sig" },
            },
        });
        expect(event.request).toEqual({
            url: "https://shop.scheniders.com/checkout?phone=[phone]",
            headers: { "user-agent": "Mozilla" },
        });
    });

    it("redacts exception messages, extras, breadcrumbs and custom contexts", () => {
        const event = scrubSentryEvent({
            message: "send to 07701234567 failed",
            exception: { values: [{ value: "Customer 07801234567 not found" }] },
            extra: { arguments: ["[Auto Follow-up] failed", { customer_phone: "07701234567", order_id: "1" }] },
            breadcrumbs: [{ message: "fetch /rest/v1/x?phone=eq.07701234567", data: { url: "/x?email=a@b.co" } }],
            contexts: { order: { customer_name: "Ali", status: "pending" }, os: { name: "Android" } },
            user: { id: "u1", email: "a@b.co", ip_address: "1.2.3.4" },
        });
        expect(event.message).toBe("send to [phone] failed");
        expect(event.exception?.values?.[0]?.value).toBe("Customer [phone] not found");
        expect(event.extra).toEqual({ arguments: ["[Auto Follow-up] failed", { customer_phone: "[redacted]", order_id: "1" }] });
        expect(event.breadcrumbs?.[0]).toEqual({ message: "fetch /rest/v1/x?phone=eq.[phone]", data: { url: "/x?email=[email]" } });
        expect(event.contexts?.order).toEqual({ customer_name: "[redacted]", status: "pending" });
        expect(event.contexts?.os).toEqual({ name: "Android" });
        expect(event.user).toEqual({ id: "u1" });
    });

    it("redacts the Prime login in fetch breadcrumbs and spans", () => {
        const url = "https://prime.example/external/merchant-shops/merchant_q";
        const event = scrubSentryEvent({
            breadcrumbs: [{ message: `GET ${url}`, data: { url, method: "GET", status_code: 200 } }],
            spans: [{ description: `GET ${url}`, data: { "http.url": url, "url.path": "/external/merchant-shops/merchant_q" } }],
        });
        expect(JSON.stringify(event)).not.toContain("merchant_q");
        expect(event.breadcrumbs?.[0]?.data).toEqual({ url: "https://prime.example/external/merchant-shops/[merchant]", method: "GET", status_code: 200 });
    });

    it("redacts the Prime login in the ticket list URL: message, breadcrumb http.query and url, span description and data", () => {
        const path = "/external/list-tickets/ALL/0/50?merchant-login-id=merchant_q&sort-type=desc";
        const url = `https://prime.example${path}`;
        const event = scrubSentryEvent({
            message: `Prime GET ${path} failed: 500`,
            exception: { values: [{ value: `Prime GET ${path} failed: 500` }] },
            breadcrumbs: [
                {
                    message: `GET ${url}`,
                    data: { url: "https://prime.example/external/list-tickets/ALL/0/50", "http.query": "?merchant-login-id=merchant_q&sort-type=desc", method: "GET" },
                },
            ],
            spans: [
                {
                    description: `GET ${url}`,
                    data: { "http.url": url, "url.full": url, "url.query": "merchant-login-id=merchant_q&sort-type=desc", "http.query": "?merchant-login-id=merchant_q&sort-type=desc" },
                },
            ],
        });
        expect(JSON.stringify(event)).not.toContain("merchant_q");
        expect(event.message).toBe("Prime GET /external/list-tickets/ALL/0/50?merchant-login-id=[merchant]&sort-type=desc failed: 500");
        expect(event.breadcrumbs?.[0]?.data?.["http.query"]).toBe("?merchant-login-id=[merchant]&sort-type=desc");
        expect(event.spans?.[0]?.description).toBe("GET https://prime.example/external/list-tickets/ALL/0/50?merchant-login-id=[merchant]&sort-type=desc");
        expect(event.spans?.[0]?.data?.["url.query"]).toBe("merchant-login-id=[merchant]&sort-type=desc");
    });

    it("titles a console-logged Supabase error by its message, not [object Object]", () => {
        const event = scrubSentryEvent({
            message: "[queries.listAttributeDefs] [object Object]",
            extra: { arguments: ["[queries.listAttributeDefs]", { code: "", message: "TimeoutError: The operation was aborted due to timeout" }] },
        });
        expect(event.message).toBe("[queries.listAttributeDefs] TimeoutError: The operation was aborted due to timeout");
    });

    it("redacts a phone that the rebuilt title brings in", () => {
        const event = scrubSentryEvent({
            message: "[x] [object Object]",
            extra: { arguments: ["[x]", { message: "no customer 07701234567" }] },
        });
        expect(event.message).toBe("[x] no customer [phone]");
    });

    it("titles a plain-object exception by its message", () => {
        const event = scrubSentryEvent({
            exception: { values: [{ value: "Object captured as exception with keys: code, details, hint, message" }] },
            extra: { __serialized__: { code: "", message: "AbortError: signal is aborted without reason" } },
        });
        expect(event.exception?.values?.[0]?.value).toBe("AbortError: signal is aborted without reason");
    });

    it("keeps an error's class name but still redacts a person's name", () => {
        const event = scrubSentryEvent({ extra: { err: { name: "TimeoutError", message: "x" }, customer: { name: "Ali" } } });
        expect(event.extra).toEqual({ err: { name: "TimeoutError", message: "x" }, customer: { name: "[redacted]" } });
    });

    it("keeps tenant and role tags but redacts personal ones", () => {
        const event = scrubSentryEvent({ tags: { tenant_id: "t1", user_role: "owner", customer_phone: "07701234567" } });
        expect(event.tags).toEqual({ tenant_id: "t1", user_role: "owner", customer_phone: "[redacted]" });
    });
});

describe("baseSentryOptions", () => {
    it("stays off without a DSN and tags every event with its app", () => {
        const off = baseSentryOptions({ app: "storefront", dsn: undefined, vercelEnv: undefined, tracesSampleRate: 0.05 });
        expect(off.enabled).toBe(false);
        expect(off.environment).toBe("development");
        expect(off.sendDefaultPii).toBe(false);
        const on = baseSentryOptions({ app: "platform", dsn: "https://k@o1.ingest.sentry.io/1", vercelEnv: "production", tracesSampleRate: 0.2 });
        expect(on.enabled).toBe(true);
        expect(on.environment).toBe("production");
        expect(on.initialScope).toEqual({ tags: { app: "platform" } });
    });

    it("sends logs only through the log scrubber", () => {
        const options = baseSentryOptions({ app: "admin", dsn: "https://k@o1.ingest.sentry.io/1", vercelEnv: "production", tracesSampleRate: 1 });
        expect(options.enableLogs).toBe(true);
        expect(options.beforeSendLog).toBe(scrubSentryLog);
    });

    it("traces the checkout every time when asked to and the rest at the rate", () => {
        const inheritOrSampleWith = (rate: number) => rate;
        const store = baseSentryOptions({
            app: "storefront",
            dsn: "https://k@o1.ingest.sentry.io/1",
            vercelEnv: "production",
            tracesSampleRate: 0.2,
            alwaysTrace: STORE_CHECKOUT_TRANSACTION,
        });
        expect(store.tracesSampler({ name: "POST /api/checkout/orders", inheritOrSampleWith })).toBe(1);
        expect(store.tracesSampler({ name: "GET /s/[tenant]/products/[slug]", inheritOrSampleWith })).toBe(0.2);
        const app = baseSentryOptions({ app: "platform", dsn: undefined, vercelEnv: undefined, tracesSampleRate: 0.5 });
        expect(app.tracesSampler({ name: "POST /api/checkout/orders", inheritOrSampleWith })).toBe(0.5);
    });
});

describe("traceSampler", () => {
    it("keeps the decision of a trace the browser already started", () => {
        // Sentry's inheritOrSampleWith answers the parent's decision when there is one.
        const sampledByBrowser = (_rate: number) => 1;
        const droppedByBrowser = (_rate: number) => 0;
        const sample = traceSampler(0.2, STORE_CHECKOUT_TRANSACTION);
        expect(sample({ name: "GET /s/[tenant]", inheritOrSampleWith: sampledByBrowser })).toBe(1);
        expect(sample({ name: "GET /s/[tenant]", inheritOrSampleWith: droppedByBrowser })).toBe(0);
        expect(sample({ name: "POST /api/checkout/orders", inheritOrSampleWith: droppedByBrowser })).toBe(1);
    });
});

describe("STORE_CHECKOUT_TRANSACTION", () => {
    it("names the checkout page and its order calls", () => {
        for (const name of [
            "/checkout",
            "/checkout/success",
            "/s/scheniders/checkout",
            "GET /s/[tenant]/checkout",
            "GET /s/[tenant]/checkout/success",
            "POST /api/checkout/orders",
            "POST /api/checkout/orders/[id]/upsell",
            "/checkout?step=2",
        ]) {
            expect(STORE_CHECKOUT_TRANSACTION.test(name), name).toBe(true);
        }
    });

    it("leaves every other page alone", () => {
        for (const name of ["/products/fusion", "GET /s/[tenant]/cart", "POST /api/cart/abandoned", "/checkout-guide", "middleware POST"]) {
            expect(STORE_CHECKOUT_TRANSACTION.test(name), name).toBe(false);
        }
    });
});

describe("scrubSentryLog", () => {
    it("redacts phones and emails in the logged line", () => {
        const log = scrubSentryLog({ message: "[orders] confirm failed for 07701234567 (owner@shop.iq)" });
        expect(log.message).toBe("[orders] confirm failed for [phone] ([email])");
    });

    it("rebuilds a line with an object argument from the scrubbed arguments", () => {
        // console.warn("[prime] send failed for", "07701234567", { customer_name: "Ahmed", orderId: "4261102017" }),
        // as the console integration hands it over: the object is in the text whole.
        const log = scrubSentryLog({
            message: '[prime] send failed for 07701234567 {"customer_name":"Ahmed","orderId":"4261102017"}',
            attributes: {
                "sentry.origin": "auto.log.console",
                "sentry.message.template": "[prime] send failed for {} {}",
                "sentry.message.parameter.0": "07701234567",
                "sentry.message.parameter.1": { customer_name: "Ahmed", orderId: "4261102017" },
            },
        });
        expect(log.message).toBe('[prime] send failed for [phone] {"customer_name":"[redacted]","orderId":"4261102017"}');
        expect(log.message).not.toContain("Ahmed");
    });

    it("keeps ten or more arguments in their order", () => {
        const attributes: Record<string, unknown> = { "sentry.message.template": `n${" {}".repeat(11)}` };
        for (let i = 0; i < 11; i += 1) attributes[`sentry.message.parameter.${i}`] = i;
        expect(scrubSentryLog({ message: "n 0 1 2 3 4 5 6 7 8 9 10", attributes }).message).toBe("n 0 1 2 3 4 5 6 7 8 9 10");
    });

    it("scrubs logged arguments and a logged object's fields, keeps the SDK's own attributes", () => {
        const log = scrubSentryLog({
            message: "x",
            attributes: {
                "sentry.release": "cce9921",
                "sentry.environment": "production",
                "sentry.sdk.name": "sentry.javascript.nextjs",
                "sentry.origin": "auto.log.console",
                "server.address": "169.254.100.6",
                "sentry.message.template": "send failed for {} {}",
                "sentry.message.parameter.0": "+964 770 123 4567",
                "sentry.message.parameter.1": { customer_name: "Ahmed", orderId: "4261102017" },
                customer_phone: "07701234567",
                tenantId: "b5c4f2d4-834f-4af4-822d-9b9826a8f45a",
                "user.id": "u1",
                "user.email": "owner@shop.iq",
                "user.name": "Ali",
            },
        });
        expect(log.attributes).toEqual({
            "sentry.release": "cce9921",
            "sentry.environment": "production",
            "sentry.sdk.name": "sentry.javascript.nextjs",
            "sentry.origin": "auto.log.console",
            "server.address": "169.254.100.6",
            "sentry.message.template": "send failed for {} {}",
            "sentry.message.parameter.0": "[phone]",
            "sentry.message.parameter.1": { customer_name: "[redacted]", orderId: "4261102017" },
            customer_phone: "[redacted]",
            tenantId: "b5c4f2d4-834f-4af4-822d-9b9826a8f45a",
            "user.id": "u1",
        });
    });
});

describe("SENTRY_IGNORE_ERRORS", () => {
    // Sentry matches a string entry as a substring of "Type: message", a RegExp with test().
    const ignored = (message: string) =>
        SENTRY_IGNORE_ERRORS.some((rule) => (typeof rule === "string" ? message.includes(rule) : rule.test(message)));

    it("drops the auth lock handover abort (SCHENIDERS-17) but keeps other aborts", () => {
        expect(ignored("AbortError: Lock broken by another request with the 'steal' option.")).toBe(true);
        expect(ignored("AbortError: signal is aborted without reason")).toBe(false);
    });

    it("drops the Instagram/Facebook iOS in-app browser bridge error (SCHENIDERS-29)", () => {
        expect(ignored("TypeError: undefined is not an object (evaluating 'window.webkit.messageHandlers')")).toBe(true);
        expect(ignored("TypeError: undefined is not an object (evaluating 'product.variants')")).toBe(false);
    });
});

describe("SENTRY_DENY_URLS", () => {
    const denied = (url: string) => SENTRY_DENY_URLS.some((rule) => rule.test(url));

    it("drops errors thrown inside Facebook's in-app browser script (SCHENIDERS-2D), keeps our pages", () => {
        expect(denied("app://browser_declutter")).toBe(true);
        expect(denied("https://scheniders.usefermi.com/_next/static/chunks/app.js")).toBe(false);
        expect(denied("app:///products/fusion")).toBe(false);
    });
});

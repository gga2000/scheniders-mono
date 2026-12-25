import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createPrimeClient, isPrimeUnreachable, jwtExpiryMs, PrimeApiError } from "./client";

const config = { baseUrl: "https://prime.test/myp/webapi", systemCode: "SYS", password: "pw", initialToken: "init" };

/** A JWT whose payload carries `exp` (seconds). Signature is irrelevant here. */
const jwt = (expSeconds: number) =>
    `x.${Buffer.from(JSON.stringify({ sub: "s", exp: expSeconds })).toString("base64url")}.sig`;

const json = (status: number, body: unknown) =>
    new Response(body === undefined ? "" : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const future = () => Math.floor(Date.now() / 1000) + 30 * 86_400;

const payload = {
    merchantLoginId: "m", senderId: 1, custReceiptNoOri: "1001", senderSystemCaseIdWithCharacters: "1001",
    receiverName: "A", receiverHp1: "07701234567", state: "BGD", locationDetails: "x", receiptAmtIqd: 1000,
    qty: 1, productInfo: "p", rmk: "", haveReturnItems: "N" as const,
};

describe("jwtExpiryMs", () => {
    it("reads exp, and gives null for a token without a readable payload", () => {
        expect(jwtExpiryMs(jwt(100))).toBe(100_000);
        expect(jwtExpiryMs("not-a-jwt")).toBeNull();
        expect(jwtExpiryMs("a.%%%.c")).toBeNull();
    });
});

describe("createPrimeClient", () => {
    it("signs in once, sends the JWT as a Bearer header, and reuses it", async () => {
        const token = jwt(future());
        const fetchImpl = vi.fn<typeof fetch>()
            .mockResolvedValueOnce(json(200, { accessToken: token }))
            .mockResolvedValueOnce(json(200, { "1001": 52176640 }))
            .mockResolvedValueOnce(json(200, { "1001": 52176640 }));
        const client = createPrimeClient(config, fetchImpl);

        expect(await client.createShipment(payload)).toBe(52176640);
        expect(await client.createShipment(payload)).toBe(52176640);

        expect(fetchImpl).toHaveBeenCalledTimes(3);
        const [loginUrl, loginInit] = fetchImpl.mock.calls[0];
        expect(loginUrl).toBe("https://prime.test/myp/webapi/auth/external-system-login");
        expect(JSON.parse(String(loginInit?.body))).toEqual({ login: "SYS", password: "pw", initialToken: "init" });
        const [shipUrl, shipInit] = fetchImpl.mock.calls[1];
        expect(shipUrl).toBe("https://prime.test/myp/webapi/external/create-shipments");
        expect((shipInit?.headers as Record<string, string>).Authorization).toBe(`Bearer ${token}`);
        expect(JSON.parse(String(shipInit?.body))).toEqual([payload]);
    });

    it("signs in again and retries once when Prime says the token expired", async () => {
        const fetchImpl = vi.fn<typeof fetch>()
            .mockResolvedValueOnce(json(200, { accessToken: jwt(future()) }))
            .mockResolvedValueOnce(json(401, { status: 401, error: "Unauthorized" }))
            .mockResolvedValueOnce(json(200, { accessToken: jwt(future() + 1) }))
            .mockResolvedValueOnce(json(200, [{ caseid: 7, shipmentStatus: "DELIVERED", stepCode: "DLEIVERD", shipmentCharge: 6000 }]));
        const client = createPrimeClient(config, fetchImpl);

        expect(await client.shipmentsInfo([7])).toEqual([{ caseid: 7, shipmentStatus: "DELIVERED", stepCode: "DLEIVERD", shipmentCharge: 6000 }]);
        expect(fetchImpl).toHaveBeenCalledTimes(4);
    });

    it("keeps parallel calls from signing in over each other when Prime ends the old token (SCHENIDERS-37)", async () => {
        vi.useFakeTimers();
        try {
            const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
            // Prime keeps one live token per system account: a sign-in ends the one before it,
            // and a call is judged when Prime answers it. Delays (ms) per state: first try, retry.
            let live = "";
            let logins = 0;
            const delays: Record<string, number[]> = { BGD: [0, 0], DWN: [30, 0], BBL: [5, 35] };
            const fetchImpl = vi.fn<typeof fetch>(async (url, init) => {
                if (String(url).endsWith("/auth/external-system-login")) {
                    const issued = jwt(future() + ++logins);
                    await sleep(10);
                    live = issued;
                    return json(200, { accessToken: issued });
                }
                const { state } = z.object({ state: z.string() }).parse(JSON.parse(String(init?.body)));
                await sleep(delays[state]?.shift() ?? 0);
                const auth = (init?.headers as Record<string, string>).Authorization;
                return auth === `Bearer ${live}`
                    ? json(200, { shipmentCharge: 5000 })
                    : json(401, { errorMessage: "رمز الدخول غير صالح أو منتهي الصلاحية" });
            });
            const client = createPrimeClient(config, fetchImpl);

            const warm = client.shipmentCharge("m", "KRB", 1000);
            await vi.runAllTimersAsync();
            expect(await warm).toBe(5000);

            live = "signed-in-on-another-instance";
            const fees = Promise.allSettled(["BGD", "DWN", "BBL"].map((state) => client.shipmentCharge("m", state, 1000)));
            await vi.runAllTimersAsync();

            expect((await fees).map((fee) => (fee.status === "fulfilled" ? fee.value : fee.reason.message))).toEqual([5000, 5000, 5000]);
            // One sign-in to start, one to replace the token the other instance ended: no more.
            expect(logins).toBe(2);
        } finally {
            vi.useRealTimers();
        }
    });

    describe("one token for every server instance", () => {
        /** Prime with one live token per system account: each sign-in ends the one before it. */
        function fakePrime() {
            const prime = { live: "", logins: 0 };
            const fetchImpl = vi.fn<typeof fetch>(async (url, init) => {
                if (String(url).endsWith("/auth/external-system-login")) {
                    prime.live = jwt(future() + ++prime.logins);
                    return json(200, { accessToken: prime.live });
                }
                const auth = (init?.headers as Record<string, string>).Authorization;
                return auth === `Bearer ${prime.live}`
                    ? json(200, { shipmentCharge: 5000 })
                    : json(401, { errorMessage: "رمز الدخول غير صالح أو منتهي الصلاحية" });
            });
            return { prime, fetchImpl };
        }

        /** The shared store, as prime_system_session keeps it: a token that expires sooner never replaces a later one. */
        function memoryStore() {
            let saved: { token: string; expiresAt: number } | null = null;
            return {
                read: vi.fn(async () => saved?.token ?? null),
                save: vi.fn(async (token: string, expiresAt: Date) => {
                    if (!saved || saved.expiresAt <= expiresAt.getTime()) saved = { token, expiresAt: expiresAt.getTime() };
                }),
            };
        }

        it("a second instance takes the saved token instead of signing in and ending the first one's", async () => {
            const { prime, fetchImpl } = fakePrime();
            const session = memoryStore();
            const first = createPrimeClient(config, fetchImpl, { session });
            const second = createPrimeClient(config, fetchImpl, { session });

            expect(await first.shipmentCharge("m", "BGD", 1000)).toBe(5000);
            expect(await second.shipmentCharge("m", "BGD", 1000)).toBe(5000);
            expect(await first.shipmentCharge("m", "BGD", 1000)).toBe(5000);

            expect(prime.logins).toBe(1);
            expect(session.save).toHaveBeenCalledTimes(1);
        });

        it("when Prime ends the shared token, one instance signs in and the others take its new token", async () => {
            const { prime, fetchImpl } = fakePrime();
            const session = memoryStore();
            const first = createPrimeClient(config, fetchImpl, { session });
            const second = createPrimeClient(config, fetchImpl, { session });
            await first.shipmentCharge("m", "BGD", 1000);
            await second.shipmentCharge("m", "BGD", 1000);

            prime.live = "ended-by-prime";
            expect(await first.shipmentCharge("m", "BGD", 1000)).toBe(5000);
            expect(await second.shipmentCharge("m", "BGD", 1000)).toBe(5000);
            expect(await first.shipmentCharge("m", "BGD", 1000)).toBe(5000);

            expect(prime.logins).toBe(2);
        });

        it("signs in when the saved token is about to expire", async () => {
            const { prime, fetchImpl } = fakePrime();
            const session = memoryStore();
            await session.save(jwt(Math.floor(Date.now() / 1000) + 60), new Date(Date.now() + 60_000));

            expect(await createPrimeClient(config, fetchImpl, { session }).shipmentCharge("m", "BGD", 1000)).toBe(5000);
            expect(prime.logins).toBe(1);
        });
    });

    it("turns Prime's validation body into a PrimeApiError with its code", async () => {
        const fetchImpl = vi.fn<typeof fetch>()
            .mockResolvedValueOnce(json(200, { accessToken: jwt(future()) }))
            .mockResolvedValueOnce(json(422, { errorCode: 29, errorMessage: "Invalid receiver phone", errorType: "VALIDATION" }));
        const client = createPrimeClient(config, fetchImpl);

        const err = await client.createShipment(payload).catch((e: unknown) => e);
        expect(err).toBeInstanceOf(PrimeApiError);
        expect(err).toMatchObject({ status: 422, code: 29, message: "Invalid receiver phone" });
    });

    it("reports a refused login without a body", async () => {
        const fetchImpl = vi.fn<typeof fetch>().mockResolvedValueOnce(json(401, undefined));
        const err = await createPrimeClient(config, fetchImpl).stepNames().catch((e: unknown) => e);
        expect(err).toMatchObject({ status: 401, message: "Prime refused the system login" });
    });

    it("fails when Prime answers without a case for our receipt", async () => {
        const fetchImpl = vi.fn<typeof fetch>()
            .mockResolvedValueOnce(json(200, { accessToken: jwt(future()) }))
            .mockResolvedValueOnce(json(200, { "9999": 1 }));
        await expect(createPrimeClient(config, fetchImpl).createShipment(payload)).rejects.toBeInstanceOf(PrimeApiError);
    });

    it("maps step codes to their Arabic names", async () => {
        const fetchImpl = vi.fn<typeof fetch>()
            .mockResolvedValueOnce(json(200, { accessToken: jwt(future()) }))
            .mockResolvedValueOnce(json(200, [{ code: "ONWAY", name: "عند مندوب التوصيل", nameEn: "With delivery agent" }, { code: "NEW", name: null, nameEn: null }]));
        const names = await createPrimeClient(config, fetchImpl).stepNames();
        expect(names.get("ONWAY")).toBe("عند مندوب التوصيل");
        expect(names.get("NEW")).toBe("NEW");
    });

    it("skips one odd line and still reads the rest, and says so when none can be read", async () => {
        const logged = vi.spyOn(console, "error").mockImplementation(() => {});
        const answers = [
            [{ caseid: 1, shipmentStatus: "DELIVERED" }, { caseid: "x", shipmentStatus: 5 }, { caseid: 3, shipmentStatus: "ONWAY" }],
            [{ caseid: "x" }],
        ];
        const fetchImpl = (async (url: string | URL | Request) =>
            new Response(JSON.stringify(String(url).includes("login") ? { accessToken: "t".repeat(20) } : answers.shift()), { status: 200 })) as typeof fetch;
        const client = createPrimeClient(config, fetchImpl);
        expect((await client.shipmentsInfo([1, 2, 3])).map((i) => i.caseid)).toEqual([1, 3]);
        expect(logged).toHaveBeenCalledWith("Prime shipments-info: one line skipped", { caseid: "x", fields: ["caseid", "shipmentStatus"] });
        await expect(client.shipmentsInfo([1])).rejects.toThrow();
        logged.mockRestore();
    });

    it("refuses more ids than one shipments-info call takes, and skips the call for none", async () => {
        const fetchImpl = vi.fn<typeof fetch>();
        const client = createPrimeClient(config, fetchImpl);
        expect(await client.shipmentsInfo([])).toEqual([]);
        await expect(client.shipmentsInfo(Array.from({ length: 51 }, (_, i) => i + 1))).rejects.toThrow();
        expect(fetchImpl).not.toHaveBeenCalled();
    });

    it("reads the status whether Prime calls it shipmentStatus (live) or status (its guide)", async () => {
        const fetchImpl = vi.fn<typeof fetch>()
            .mockResolvedValueOnce(json(200, { accessToken: jwt(future()) }))
            .mockResolvedValueOnce(json(200, [{ caseid: 1, status: "DELIVERED", stepCode: "DLEIVERD" }, { caseid: 2, shipmentStatus: "ONWAY" }, { caseid: 3 }]));
        const infos = await createPrimeClient(config, fetchImpl).shipmentsInfo([1, 2, 3]);
        expect(infos.map((i) => i.shipmentStatus)).toEqual(["DELIVERED", "ONWAY", null]);
    });

    it("a 2xx with no body is Prime refusing the write, reported with that status", async () => {
        const fetchImpl = vi.fn<typeof fetch>()
            .mockResolvedValueOnce(json(200, { accessToken: jwt(future()) }))
            .mockResolvedValueOnce(new Response(null, { status: 204 }));
        const err = await createPrimeClient(config, fetchImpl).createShipment(payload).catch((e: unknown) => e);
        expect(err).toBeInstanceOf(PrimeApiError);
        expect(err).toMatchObject({ status: 204 });
        expect(isPrimeUnreachable(err)).toBe(false);
        expect(fetchImpl).toHaveBeenCalledTimes(2);
    });

    it("asks once more after a server fault, then finds the case by its receipt", async () => {
        const fetchImpl = vi.fn<typeof fetch>()
            .mockResolvedValueOnce(json(200, { accessToken: jwt(future()) }))
            .mockRejectedValueOnce(new TypeError("fetch failed"))
            .mockResolvedValueOnce(json(502, undefined))
            .mockResolvedValueOnce(json(200, [{ caseid: 4242, custReceiptNoOri: "1001", stepCode: "READYTOPICKUP" }]));
        const client = createPrimeClient(config, fetchImpl, { retryDelayMs: 0 });

        expect(await client.createShipment(payload)).toBe(4242);
        expect(fetchImpl).toHaveBeenCalledTimes(4);
        const [searchUrl, searchInit] = fetchImpl.mock.calls[3];
        expect(searchUrl).toBe("https://prime.test/myp/webapi/external/search-shipments?page=1");
        expect(JSON.parse(String(searchInit?.body))).toEqual({ receiptNoOri: "1001", shop: 1 });
    });

    it("gives up as unreachable when the retry and the lookup both fail, without retrying a refusal", async () => {
        const fetchImpl = vi.fn<typeof fetch>()
            .mockResolvedValueOnce(json(200, { accessToken: jwt(future()) }))
            .mockRejectedValueOnce(new TypeError("fetch failed"))
            .mockRejectedValueOnce(new TypeError("fetch failed"))
            .mockRejectedValueOnce(new TypeError("fetch failed"))
            .mockResolvedValueOnce(json(422, { errorCode: 21, errorMessage: "المبلغ المدخل خارج الحدود المسموح بها.", errorType: "VALIDATION" }));
        const client = createPrimeClient(config, fetchImpl, { retryDelayMs: 0 });

        const down = await client.createShipment(payload).catch((e: unknown) => e);
        expect(isPrimeUnreachable(down)).toBe(true);
        expect(fetchImpl).toHaveBeenCalledTimes(4);

        const refused = await client.createShipment(payload).catch((e: unknown) => e);
        expect(refused).toMatchObject({ status: 422, code: 21 });
        expect(fetchImpl).toHaveBeenCalledTimes(5);
    });

    it("parallel calls on a cold instance share one sign-in", async () => {
        const fetchImpl = vi.fn<typeof fetch>(async (url) => {
            if (String(url).endsWith("/auth/external-system-login")) return json(200, { accessToken: jwt(future()) });
            return json(200, { "1001": 1 });
        });
        const client = createPrimeClient(config, fetchImpl);
        await Promise.all([client.createShipment(payload), client.createShipment(payload), client.createShipment(payload)]);
        const logins = fetchImpl.mock.calls.filter(([url]) => String(url).endsWith("/auth/external-system-login"));
        expect(logins).toHaveLength(1);
    });

    it("re-signs in a short-lived token before it expires instead of on every call", async () => {
        const fetchImpl = vi.fn<typeof fetch>(async (url) => {
            if (String(url).endsWith("/auth/external-system-login")) return json(200, { accessToken: jwt(Math.floor(Date.now() / 1000) + 600) });
            return json(200, { "1001": 1 });
        });
        const client = createPrimeClient(config, fetchImpl);
        await client.createShipment(payload);
        await client.createShipment(payload);
        const logins = fetchImpl.mock.calls.filter(([url]) => String(url).endsWith("/auth/external-system-login"));
        expect(logins).toHaveLength(1);
    });

    it("reads the step names once per day", async () => {
        const fetchImpl = vi.fn<typeof fetch>()
            .mockResolvedValueOnce(json(200, { accessToken: jwt(future()) }))
            .mockResolvedValueOnce(json(200, [{ code: "ONWAY", name: "عند مندوب التوصيل" }]));
        const client = createPrimeClient(config, fetchImpl);
        expect((await client.stepNames()).get("ONWAY")).toBe("عند مندوب التوصيل");
        expect((await client.stepNames()).get("ONWAY")).toBe("عند مندوب التوصيل");
        expect(fetchImpl).toHaveBeenCalledTimes(2);
    });

    it("identifies itself and asks for Arabic on every call", async () => {
        const fetchImpl = vi.fn<typeof fetch>()
            .mockResolvedValueOnce(json(200, { accessToken: jwt(future()) }))
            .mockResolvedValueOnce(json(200, []));
        await createPrimeClient(config, fetchImpl).stepNames();
        for (const [, init] of fetchImpl.mock.calls) {
            const headers = init?.headers as Record<string, string>;
            expect(headers["User-Agent"]).toMatch(/^Scheniders\//);
            expect(headers["Accept-Language"]).toBe("ar");
        }
    });
});

describe("edits, deletions and resends", () => {
    const signedIn = (...answers: Response[]) => {
        const fetchImpl = vi.fn<typeof fetch>().mockResolvedValueOnce(json(200, { accessToken: jwt(future()) }));
        for (const a of answers) fetchImpl.mockResolvedValueOnce(a);
        return fetchImpl;
    };
    const fields = {
        senderId: 1, receiverName: "A", receiverHp1: "07701234567", state: "BGD", locationDetails: "x",
        receiptAmtIqd: 1000, qty: 1, productInfo: "p", rmk: "", haveReturnItems: "N" as const,
    };

    it("updates with PUT and the full set of fields beside the case id", async () => {
        const fetchImpl = signedIn(json(200, 52176693));
        await createPrimeClient(config, fetchImpl).updateShipment(52176693, fields);
        const [url, init] = fetchImpl.mock.calls[1];
        expect(url).toBe("https://prime.test/myp/webapi/external/update-shipment");
        expect(init?.method).toBe("PUT");
        expect(JSON.parse(String(init?.body))).toEqual({ caseid: 52176693, ...fields });
    });

    it("a refused edit keeps Prime's code (5 = the step no longer allows edits)", async () => {
        const fetchImpl = signedIn(json(422, { errorCode: 5, errorMessage: "حالة الشحنة أو خطوتها لا تسمح بالتعديل", errorType: "VALIDATION" }));
        const err = await createPrimeClient(config, fetchImpl).updateShipment(1, fields).catch((e: unknown) => e);
        expect(err).toMatchObject({ status: 422, code: 5 });
        expect(isPrimeUnreachable(err)).toBe(false);
    });

    it("deletes with DELETE {caseid}; Prime's 'not found' and 'already received' keep their codes", async () => {
        const fetchImpl = signedIn(json(200, true), json(422, { errorCode: 4005, errorMessage: "لم يتم إيجاد الشحنة" }), json(422, { errorCode: "12", errorMessage: "استلمتها الشركة" }));
        const client = createPrimeClient(config, fetchImpl);
        await client.deleteShipment(9);
        const [url, init] = fetchImpl.mock.calls[1];
        expect(url).toBe("https://prime.test/myp/webapi/external/delete-shipment");
        expect(init?.method).toBe("DELETE");
        expect(JSON.parse(String(init?.body))).toEqual({ caseid: 9 });
        await expect(client.deleteShipment(9)).rejects.toMatchObject({ code: 4005 });
        // A code sent as a string is still read as the number.
        await expect(client.deleteShipment(9)).rejects.toMatchObject({ code: 12 });
    });

    it("a delete Prime answers with false is not taken as done", async () => {
        const fetchImpl = signedIn(json(200, false));
        await expect(createPrimeClient(config, fetchImpl).deleteShipment(9)).rejects.toBeInstanceOf(PrimeApiError);
    });

    it("asks for a resend with the fixes as Prime's column names, leaving out empty values", async () => {
        const fetchImpl = signedIn(json(200, { success: true, caseid: 7, custReceiptNoOri: "1001", resendRequestStatus: "NEW" }));
        await createPrimeClient(config, fetchImpl).requestResend(
            7,
            [{ column: "c_rcv_hp1", value: "07701234567" }, { column: "c_rmk", value: "" }],
            "  evening please ",
        );
        const [url, init] = fetchImpl.mock.calls[1];
        expect(url).toBe("https://prime.test/myp/webapi/external/update-case-status");
        expect(JSON.parse(String(init?.body))).toEqual({
            caseid: 7,
            action: "REQUEST_RESEND",
            resendRmk: "evening please",
            snagPossibleFixes: [{ fieldsToChange: [{ p_casesFieldName: "c_rcv_hp1", value: "07701234567" }] }],
        });
    });

    it("a refused resend ({success:false, errorMessage}, no code) is a refusal with Prime's words", async () => {
        const fetchImpl = signedIn(json(422, { success: false, errorMessage: "لم يتم إيجاد الشحنة" }));
        const err = await createPrimeClient(config, fetchImpl).requestResend(1, []).catch((e: unknown) => e);
        expect(err).toBeInstanceOf(PrimeApiError);
        expect(err).toMatchObject({ message: "لم يتم إيجاد الشحنة", status: 422 });
        expect(isPrimeUnreachable(err)).toBe(false);
    });
});

describe("case history and charges", () => {
    it("reads each movement in either of Prime's field spellings", async () => {
        const fetchImpl = vi.fn<typeof fetch>()
            .mockResolvedValueOnce(json(200, { accessToken: jwt(future()) }))
            .mockResolvedValueOnce(
                json(200, [
                    { district: 0, qty: 0, queueEnterDate: "2026-11-04 00:02:24", receiverName: "", shipmentStatus: "ONWAY", stepCode: "READYTOPICKUP" },
                    { createddt: "2026-11-04 09:10:00", status: "POSTPONED", stepCode: "POSTPONED" },
                ]),
            );
        const client = createPrimeClient(config, fetchImpl);

        expect(await client.caseHistory(52176701)).toEqual([
            { stepCode: "READYTOPICKUP", enteredAt: "2026-11-04 00:02:24", status: "ONWAY" },
            { stepCode: "POSTPONED", enteredAt: "2026-11-04 09:10:00", status: "POSTPONED" },
        ]);
        const [url, init] = fetchImpl.mock.calls[1];
        expect(url).toBe("https://prime.test/myp/webapi/external/case-history/52176701");
        expect(init?.method).toBe("GET");
    });

    it("a case that is not ours is Prime's 4005", async () => {
        const fetchImpl = vi.fn<typeof fetch>()
            .mockResolvedValueOnce(json(200, { accessToken: jwt(future()) }))
            .mockResolvedValueOnce(json(422, { errorCode: 4005, errorMessage: "لم يتم إيجاد الشحنة" }));
        const err = await createPrimeClient(config, fetchImpl).caseHistory(1).catch((e: unknown) => e);
        expect(err).toBeInstanceOf(PrimeApiError);
        expect((err as PrimeApiError).code).toBe(4005);
    });

    it("reads the charge, and null when Prime has no price for the state", async () => {
        const fetchImpl = vi.fn<typeof fetch>()
            .mockResolvedValueOnce(json(200, { accessToken: jwt(future()) }))
            .mockResolvedValueOnce(json(200, { shipmentCharge: 6000, stateName: "البصرة", other: { nested: true } }))
            .mockResolvedValueOnce(json(200, { shipmentCharge: null, stateName: null }));
        const client = createPrimeClient(config, fetchImpl);

        expect(await client.shipmentCharge("m", "BAS", 36_750)).toBe(6000);
        expect(await client.shipmentCharge("m", "XXX", 36_750)).toBeNull();
        const [url, init] = fetchImpl.mock.calls[1];
        expect(url).toBe("https://prime.test/myp/webapi/external/calculate-shipment-charges");
        expect(JSON.parse(String(init?.body))).toEqual({ merchantLoginId: "m", state: "BAS", receiptAmtIqd: 36_750 });
    });

    it("sends the district with the charge look-up only when one is picked", async () => {
        const fetchImpl = vi.fn<typeof fetch>()
            .mockResolvedValueOnce(json(200, { accessToken: jwt(future()) }))
            .mockResolvedValueOnce(json(200, { shipmentCharge: 5000 }));
        const client = createPrimeClient(config, fetchImpl);

        expect(await client.shipmentCharge("m", "BGD", 36_750, 212)).toBe(5000);
        expect(JSON.parse(String(fetchImpl.mock.calls[1][1]?.body))).toEqual({ merchantLoginId: "m", state: "BGD", receiptAmtIqd: 36_750, district: 212 });
    });

    it("lists a state's districts", async () => {
        const fetchImpl = vi.fn<typeof fetch>()
            .mockResolvedValueOnce(json(200, { accessToken: jwt(future()) }))
            .mockResolvedValueOnce(json(200, [{ districtId: 212, districtName: "المنصور" }, { districtId: 213, districtName: "الكرادة" }]))
            .mockResolvedValueOnce(json(200, []));
        const client = createPrimeClient(config, fetchImpl);

        expect(await client.stateDistricts("BGD")).toEqual([{ districtId: 212, districtName: "المنصور" }, { districtId: 213, districtName: "الكرادة" }]);
        expect(await client.stateDistricts("XXX")).toEqual([]);
        expect(fetchImpl.mock.calls[1][0]).toBe("https://prime.test/myp/webapi/general/state-districts/BGD");
        expect(fetchImpl.mock.calls[1][1]?.method).toBe("GET");
    });
});

describe("statements and tickets", () => {
    const signedIn = () => vi.fn<typeof fetch>().mockResolvedValueOnce(json(200, { accessToken: jwt(future()) }));

    it("lists payments and one manifest's parcels for the merchant", async () => {
        const fetchImpl = signedIn()
            .mockResolvedValueOnce(json(200, [{ id: 88001, medium: "TO_CUSTOMER_DIRECTLY", transactionAmountIqd: 250000, createdDateTime: "2026-01-14 10:22:31", confirmedReception: false, confirmationDate: null }]))
            .mockResolvedValueOnce(json(200, [{ caseid: 123456, custReceiptNoOri: "1001", receiptAmtIqd: 25000, shipmentCharge: 5000, state: "BGD" }]));
        const client = createPrimeClient(config, fetchImpl);

        expect((await client.paymentReceipts("m 1", 0, 20))[0]).toMatchObject({ id: 88001, transactionAmountIqd: 250000, confirmedReception: false });
        expect(await client.paymentCases("m 1", 88001)).toEqual([{ caseid: 123456, custReceiptNoOri: "1001", receiptAmtIqd: 25000, shipmentCharge: 5000, state: "BGD" }]);
        expect(fetchImpl.mock.calls[1][0]).toBe("https://prime.test/myp/webapi/external/merchant-payment-receipts/m%201/0/20");
        expect(fetchImpl.mock.calls[2][0]).toBe("https://prime.test/myp/webapi/external/merchant-cases-in-payment-receipt/m%201/88001");
    });

    it("lists the merchant's tickets latest first and reads a chat", async () => {
        const fetchImpl = signedIn()
            .mockResolvedValueOnce(json(200, [{ ticketId: 4100, caseId: 123456, receiptNo: "1001", subject: "استفسار", status: "OPEN", createdAt: "2026-1-14 10:22:31 AM", latestMessage: null, latestMessageAt: null }]))
            .mockResolvedValueOnce(json(200, { ticketId: 4100, chatId: 9100, caseId: 123456, status: "OPEN", messages: [{ messageId: 1, message: "hi", fromSupport: true, type: "TEXT" }] }))
            .mockResolvedValueOnce(json(200, { ticketId: 4101, chatId: 1, caseId: 2 }));
        const client = createPrimeClient(config, fetchImpl);

        expect((await client.tickets("m", 0, 50))[0].ticketId).toBe(4100);
        expect(fetchImpl.mock.calls[1][0]).toBe("https://prime.test/myp/webapi/external/list-tickets/ALL/0/50?merchant-login-id=m&sort-type=desc");
        expect((await client.ticketChat(4100)).messages).toHaveLength(1);
        // A chat Prime answers without messages still reads as an empty list.
        expect((await client.ticketChat(4101)).messages).toEqual([]);
    });

    it("opens a ticket on a case and writes into a chat", async () => {
        const fetchImpl = signedIn()
            .mockResolvedValueOnce(json(200, { ticketId: 4100, caseId: 123456, chatId: 9100, messageId: 55001 }))
            .mockResolvedValueOnce(json(200, 9100));
        const client = createPrimeClient(config, fetchImpl);

        expect(await client.openTicket(123456, "DLV_DELAYED", "متى يصل؟")).toBe(4100);
        expect(JSON.parse(String(fetchImpl.mock.calls[1][1]?.body))).toEqual({ caseId: 123456, ticket: { subjectCode: "DLV_DELAYED" }, message: "متى يصل؟" });
        await client.writeTicketMessage(4100, "شكراً");
        expect(fetchImpl.mock.calls[2][0]).toBe("https://prime.test/myp/webapi/external/ticket-chat/write-msg/4100");
        expect(JSON.parse(String(fetchImpl.mock.calls[2][1]?.body))).toEqual({ msg: "شكراً" });
    });
});

describe("merchants and shops (Fermi A3)", () => {
    it("lists the merchants linked to our system and one merchant's shops", async () => {
        const fetchImpl = vi.fn<typeof fetch>()
            .mockResolvedValueOnce(json(200, { accessToken: jwt(future()) }))
            .mockResolvedValueOnce(json(200, [{ name: "Partner", phone1: "07701234567", branch: 1, loginId: "merchant_login", active: true }]))
            .mockResolvedValueOnce(json(200, [{ id: 5510, name: "Main Shop", phone1: "07701234567", active: true }]));
        const client = createPrimeClient(config, fetchImpl);

        expect(await client.merchants()).toEqual([{ name: "Partner", phone1: "07701234567", loginId: "merchant_login", active: true }]);
        expect(await client.merchantShops("merchant login")).toEqual([{ id: 5510, name: "Main Shop", active: true }]);
        expect(fetchImpl.mock.calls[1]?.[0]).toBe("https://prime.test/myp/webapi/external/merchants");
        expect(fetchImpl.mock.calls[2]?.[0]).toBe("https://prime.test/myp/webapi/external/merchant-shops/merchant%20login");
    });
});

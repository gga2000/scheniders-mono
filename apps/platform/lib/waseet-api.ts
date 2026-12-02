/**
 * Al-Waseet Delivery API Client
 *
 * Server-side module for all Al-Waseet API interactions.
 * Handles authentication, rate limiting, retries, and audit logging.
 *
 * API Docs: https://al-waseet.com/apis-main/index#Integration
 * Base URL: https://api.alwaseet-iq.net/v1/merchant/
 * Content-Type: multipart/form-data (NOT JSON)
 * Auth: Token passed as ?token= query parameter
 * Rate Limit: 30 requests per 30 seconds per user
 */

import { z } from "zod";
import { providerBaseUrls } from "@/lib/env";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { formatPhoneToStandard } from "@/lib/order-utils";
import { extractGovernorate } from "@/lib/address-validator";
import type { Order } from "@/types/order";
import { doorCashAmounts } from "@/lib/order-money";
import { mergeOrderItems } from "@/lib/merge-order-items";
import type {
    WaseetApiResult,
    WaseetCity,
    WaseetRegion,
    WaseetPackageSize,
    WaseetStatus,
    WaseetCreateOrderBody,
    WaseetCreateOrderResponse,
    WaseetMerchantOrder,
    WaseetInvoice,
    WaseetInvoiceOrdersResponse,
    WaseetCityMapping,
} from "@/types/waseet";
import { PROVIDER_TIMEOUT_MS, requestNeverSent } from "@/lib/request-never-sent";
import { deliveryContact } from "@scheniders/shared";

// =============================================
// CONSTANTS
// =============================================

const BASE_URL = `${providerBaseUrls.WASEET_API_BASE_URL}/v1/merchant`;
const MAX_RETRIES = 2;
const RETRY_DELAY_MS = 1000;
const RATE_LIMIT_WINDOW_MS = 30_000;
const RATE_LIMIT_MAX_REQUESTS = 28; // Leave 2-request buffer from the 30 limit

// =============================================
// RATE LIMITER
// =============================================

class RateLimiter {
    private timestamps: number[] = [];

    canProceed(): boolean {
        const now = Date.now();
        this.timestamps = this.timestamps.filter(t => now - t < RATE_LIMIT_WINDOW_MS);
        return this.timestamps.length < RATE_LIMIT_MAX_REQUESTS;
    }

    record(): void {
        this.timestamps.push(Date.now());
    }

    waitTime(): number {
        if (this.canProceed()) return 0;
        const oldest = this.timestamps[0];
        return RATE_LIMIT_WINDOW_MS - (Date.now() - oldest) + 100; // +100ms safety buffer
    }
}

const rateLimiter = new RateLimiter();

// =============================================
// TOKEN MANAGEMENT
// =============================================

// The Al-Waseet login is one platform account (WASEET_USERNAME/PASSWORD env),
// so its token is cached in this server process, never in app_settings: that
// table is per store and store admins can write their own rows, so a store could
// plant a "waseet_token" row and have every store's parcels sent to its account.
let cachedToken: string | null = null;

/**
 * Get the cached Al-Waseet token, or login to get a new one.
 */
async function getToken(): Promise<string> {
    if (cachedToken) return cachedToken;
    return await login();
}

/**
 * Al-Waseet sometimes answers with an HTML page (maintenance, proxy error)
 * instead of JSON. response.json() then fails with "Unexpected token '<'",
 * which says nothing useful. Read the body as text and name the real problem.
 */
export async function readWaseetJson(response: Response): Promise<WaseetEnvelope> {
    const body = await response.text();
    try {
        return JSON.parse(body) as WaseetEnvelope;
    } catch {
        const type = response.headers.get("content-type") ?? "unknown type";
        throw new Error(`Al-Waseet sent a non-JSON reply (HTTP ${response.status}, ${type}); the service may be down`);
    }
}

/** Al-Waseet's reply shape: { status, errNum, msg, data }. */
interface WaseetEnvelope {
    status?: boolean;
    errNum?: string | number;
    msg?: string;
    data?: unknown;
}

/**
 * Login to Al-Waseet API and cache the token.
 * Token persists until password change per API docs.
 */
async function login(): Promise<string> {
    const username = process.env.WASEET_USERNAME;
    const password = process.env.WASEET_PASSWORD;

    if (!username || !password) {
        throw new Error("WASEET_USERNAME and WASEET_PASSWORD environment variables must be configured");
    }

    const formData = new FormData();
    formData.append("username", username);
    formData.append("password", password);

    const response = await fetch(`${BASE_URL}/login`, {
        method: "POST",
        body: formData,
        signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });

    const result = await readWaseetJson(response);

    if (!response.ok || !result?.status) {
        throw new Error(`Al-Waseet login failed: ${result?.msg || `HTTP ${response.status}`}`);
    }

    const parsed = z.object({ token: z.string().min(1) }).safeParse(result.data);
    const token = parsed.success ? parsed.data.token : null;
    if (!token) {
        throw new Error("Al-Waseet login response missing token in data.token");
    }

    cachedToken = token;
    console.log("[Waseet] Login successful, token cached");
    return token;
}

/**
 * Clear cached token (call on persistent auth failures).
 */
async function clearToken(): Promise<void> {
    cachedToken = null;
}

// =============================================
// CORE REQUEST FUNCTION
// =============================================

interface WaseetRequestOptions {
    requiresAuth?: boolean;
    orderId?: string;        // Link to our order UUID for audit
    triggeredBy?: string;    // 'manual' | 'cron' | 'batch'
}

/**
 * Make a request to the Al-Waseet API with retry, rate limiting, and audit logging.
 *
 * CRITICAL NOTES (from API docs):
 * - Content-Type is multipart/form-data (uses FormData, NOT JSON)
 * - Token goes in query string as ?token=XXX (NOT Authorization header)
 * - Do NOT manually set Content-Type header — FormData sets it with boundary
 */
async function waseetRequest<T>(
    endpoint: string,
    method: "GET" | "POST",
    queryParams?: Record<string, string | number>,
    bodyFields?: Record<string, string | number>,
    options?: WaseetRequestOptions
): Promise<WaseetApiResult<T>> {
    const { requiresAuth = true, orderId, triggeredBy = "manual" } = options || {};
    const startTime = Date.now();
    let lastError: string | undefined;
    let didReAuth = false;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
        try {
            // Rate limit check — wait if necessary
            if (!rateLimiter.canProceed()) {
                const waitMs = rateLimiter.waitTime();
                console.warn(`[Waseet] Rate limit reached, waiting ${waitMs}ms`);
                await new Promise(r => setTimeout(r, waitMs));
            }

            // Build URL with query parameters
            const urlParams = new URLSearchParams();

            if (requiresAuth) {
                const token = await getToken();
                urlParams.set("token", token);
            }

            if (queryParams) {
                for (const [k, v] of Object.entries(queryParams)) {
                    urlParams.set(k, String(v));
                }
            }

            const queryString = urlParams.toString();
            const url = `${BASE_URL}/${endpoint}${queryString ? `?${queryString}` : ""}`;

            // Build fetch options
            const fetchOptions: RequestInit = { method, signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS) };

            if (method === "POST" && bodyFields) {
                // CRITICAL: Use FormData, NOT JSON. Al-Waseet requires multipart/form-data.
                // Do NOT set Content-Type header — FormData sets it automatically with boundary.
                const formData = new FormData();
                for (const [k, v] of Object.entries(bodyFields)) {
                    formData.append(k, String(v));
                }
                fetchOptions.body = formData;
            }

            rateLimiter.record();
            const response = await fetch(url, fetchOptions);

            // Handle 401 — re-authenticate ONCE then retry
            if (response.status === 401 && requiresAuth && !didReAuth) {
                console.warn("[Waseet] 401 received, clearing token and re-authenticating...");
                await clearToken();
                await login();
                didReAuth = true;
                continue; // Retry with new token
            }

            // Handle rate limit from server (429)
            if (response.status === 429 && attempt < MAX_RETRIES) {
                const retryAfter = RETRY_DELAY_MS * (attempt + 1) * 2;
                console.warn(`[Waseet] Rate limited (429), waiting ${retryAfter}ms`);
                await new Promise(r => setTimeout(r, retryAfter));
                continue;
            }

            const responseData = await readWaseetJson(response);
            const duration = Date.now() - startTime;

            // Audit log (fire-and-forget, never blocks)
            logWaseetApiCall(
                endpoint, method, bodyFields || queryParams || null,
                responseData, response.status, responseData?.status === true,
                null, orderId, duration, triggeredBy
            );

            // Al-Waseet returns { status: true/false, errNum, msg, data }
            if (!response.ok || responseData?.status === false) {
                return {
                    success: false,
                    error: responseData?.msg || `HTTP ${response.status}`,
                    httpStatus: response.status,
                };
            }

            return {
                success: true,
                data: responseData?.data as T,
            };

        } catch (error) {
            lastError = error instanceof Error ? error.message : "Network error";
            // A warning, not an error: a retry often succeeds, and a final
            // failure is returned to the caller, which reports it once.
            console.warn(`[Waseet] Error on attempt ${attempt + 1}/${MAX_RETRIES + 1}:`, lastError);

            // A POST that may have reached Al-Waseet (timeout, dropped
            // connection) is not sent again: create-order would make a
            // second parcel.
            if (method === "POST" && !requestNeverSent(error)) break;
            if (attempt < MAX_RETRIES) {
                await new Promise(r => setTimeout(r, RETRY_DELAY_MS * (attempt + 1)));
            }
        }
    }

    const duration = Date.now() - startTime;
    logWaseetApiCall(endpoint, method, bodyFields || queryParams || null, null, null, false, lastError || "Max retries exceeded", orderId, duration, triggeredBy);

    return { success: false, error: lastError || "Max retries exceeded" };
}

// =============================================
// AUDIT LOGGING
// =============================================

/**
 * Log Al-Waseet API call to waseet_api_logs table.
 * Fire-and-forget — never throws, never blocks.
 */
function logWaseetApiCall(
    endpoint: string,
    method: string,
    requestData: Record<string, unknown> | null,
    responseData: unknown,
    httpStatus: number | null,
    success: boolean,
    errorMessage: string | null,
    orderId: string | undefined,
    durationMs: number,
    triggeredBy: string
): void {
    // Async, non-blocking
    (async () => {
        try {
            const supabaseAdmin = createSupabaseServiceClient();
            await supabaseAdmin.from("waseet_api_logs").insert({
                endpoint,
                method,
                request_data: requestData,
                response_data: responseData as Record<string, unknown> | null,
                http_status: httpStatus,
                success,
                error_message: errorMessage,
                order_id: orderId || null,
                duration_ms: durationMs,
                triggered_by: triggeredBy,
            });
        } catch (err) {
            console.error("[Waseet] Failed to write audit log:", err);
        }
    })();
}

// =============================================
// ENDPOINT WRAPPERS
// =============================================

// --- Public endpoints (no auth required) ---

export async function fetchCities(): Promise<WaseetApiResult<WaseetCity[]>> {
    return waseetRequest("citys", "GET", undefined, undefined, { requiresAuth: false });
}

export async function fetchRegions(cityId: number): Promise<WaseetApiResult<WaseetRegion[]>> {
    return waseetRequest("regions", "GET", { city_id: cityId }, undefined, { requiresAuth: false });
}

export async function fetchPackageSizes(): Promise<WaseetApiResult<WaseetPackageSize[]>> {
    return waseetRequest("package-sizes", "GET", undefined, undefined, { requiresAuth: false });
}

// --- Auth required endpoints ---

export async function createWaseetOrder(
    body: WaseetCreateOrderBody,
    orderId?: string
): Promise<WaseetApiResult<WaseetCreateOrderResponse>> {
    // Convert the typed body to a flat Record for FormData
    const fields: Record<string, string | number> = {
        client_name: body.client_name,
        client_mobile: body.client_mobile,
        city_id: body.city_id,
        region_id: body.region_id,
        location: body.location,
        type_name: body.type_name,
        items_number: body.items_number,
        price: body.price,
        package_size: body.package_size,
        replacement: body.replacement,
    };

    if (body.client_mobile2) {
        fields.client_mobile2 = body.client_mobile2;
    }
    if (body.merchant_notes) {
        fields.merchant_notes = body.merchant_notes;
    }

    return waseetRequest("create-order", "POST", undefined, fields, { orderId });
}

export async function editWaseetOrder(
    qrId: string,
    body: Partial<WaseetCreateOrderBody>,
    orderId?: string
): Promise<WaseetApiResult<unknown>> {
    const fields: Record<string, string | number> = { qr_id: qrId };

    for (const [k, v] of Object.entries(body)) {
        if (v !== undefined && v !== null) {
            fields[k] = v as string | number;
        }
    }

    return waseetRequest("edit-order", "POST", undefined, fields, { orderId });
}

export async function fetchMerchantOrders(triggeredBy = "manual"): Promise<WaseetApiResult<WaseetMerchantOrder[]>> {
    return waseetRequest("merchant-orders", "GET", undefined, undefined, { triggeredBy });
}

export async function fetchStatuses(): Promise<WaseetApiResult<WaseetStatus[]>> {
    return waseetRequest("statuses", "GET");
}

/**
 * Fetch up to 25 orders by their Al-Waseet IDs.
 * CRITICAL: Max 25 IDs per request per API docs.
 */
export async function fetchOrdersByIdsBulk(ids: string[]): Promise<WaseetApiResult<WaseetMerchantOrder[]>> {
    if (ids.length === 0) {
        return { success: true, data: [] };
    }
    if (ids.length > 25) {
        return { success: false, error: "Maximum 25 order IDs per request" };
    }
    return waseetRequest("get-orders-by-ids-bulk", "POST", undefined, { ids: ids.join(",") });
}

export async function fetchMerchantInvoices(): Promise<WaseetApiResult<WaseetInvoice[]>> {
    return waseetRequest("get_merchant_invoices", "GET");
}

export async function fetchMerchantInvoiceOrders(invoiceId: string): Promise<WaseetApiResult<WaseetInvoiceOrdersResponse>> {
    return waseetRequest("get_merchant_invoice_orders", "GET", { invoice_id: invoiceId });
}

export async function receiveMerchantInvoice(invoiceId: string): Promise<WaseetApiResult<unknown>> {
    return waseetRequest("receive_merchant_invoice", "GET", { invoice_id: invoiceId });
}

// =============================================
// ORDER DATA MAPPER
// =============================================

export interface OrderMappingResult {
    success: boolean;
    data?: WaseetCreateOrderBody;
    errors?: string[];
}

/** Why a refund cannot go through the Al-Waseet API, as the merchant reads it. */
export const WASEET_REFUND_REFUSED =
    "هذا طلب استرجاع، والوسيط ما يكدر ينقل فلوس ترجع للزبون. دزّه ويه برايم أو رجّع المبلغ للزبون بنفسك.";

/**
 * Map our Order to Al-Waseet's create-order body.
 *
 * CRITICAL FIELD MAPPINGS (verified against API docs):
 * - phone: 07XXXXXXXXX → "+9647XXXXXXXXX" (uses formatPhoneToStandard)
 * - price: the cash the courier collects (lib/order-money doorCashAmounts):
 *   order.price + order.delivery_fee, 0 when prepaid
 * - replacement: 1 if is_replacement, else 0
 * - a refund is refused: the API has no way to pay money to the customer
 *   (WAS-REFUND), and it rejects a price of 0
 * - city_id/region_id: from waseet_city_mappings table
 * - package_size: default from settings
 */
export function mapOrderToWaseet(
    order: Order,
    cityMappings: WaseetCityMapping[],
    defaultPackageSizeId: number
): OrderMappingResult {
    // A refund pays the customer at the door. Al-Waseet's create-order body
    // has one price, the cash its courier collects, and it refuses 0, so a
    // refund sent here could only ask the customer for money (the old
    // price + delivery_fee did exactly that). Prime carries refunds; Al-Waseet
    // does not.
    if (order.is_return) {
        return { success: false, errors: [WASEET_REFUND_REFUSED] };
    }

    const errors: string[] = [];
    // A gift goes to the receiver; the sender is the second number.
    const contact = deliveryContact(order);

    // 1. Phone: 07XXXXXXXXX → +9647XXXXXXXXX
    const clientMobile = formatPhoneToStandard(contact.phone);
    if (!clientMobile.startsWith("+964") || clientMobile.length !== 14) {
        errors.push(`Invalid primary phone: "${contact.phone}" → "${clientMobile}" (expected +964XXXXXXXXXX, 14 chars)`);
    }

    let clientMobile2: string | undefined;
    if (contact.secondary) {
        const converted = formatPhoneToStandard(contact.secondary);
        if (converted.startsWith("+964") && converted.length === 14) {
            clientMobile2 = converted;
        }
        // Skip invalid secondary phones silently — not a blocking error
    }

    // 2. City/Region mapping via governorate code
    const govCode = order.validated_governorate_code || order.governorate_code;
    let cityId: number | undefined;
    let regionId: number | undefined;

    if (govCode) {
        const mapping = cityMappings.find(m => m.governorate_code === govCode.toUpperCase());
        if (mapping) {
            cityId = mapping.waseet_city_id;
            regionId = mapping.waseet_default_region_id ?? undefined;
        }
    }

    // Fallback: extract governorate from city text
    if (!cityId && order.city) {
        const { governorate } = extractGovernorate(order.city, undefined, order.address_details);
        if (governorate) {
            const mapping = cityMappings.find(m => m.governorate_code === governorate.code);
            if (mapping) {
                cityId = mapping.waseet_city_id;
                regionId = mapping.waseet_default_region_id ?? undefined;
            }
        }
    }

    if (!cityId) {
        errors.push(`Cannot map city: governorate_code="${govCode || "missing"}", city="${order.city || "missing"}"`);
    }
    if (!regionId) {
        errors.push(`No default region mapped for: governorate_code="${govCode || "missing"}"`);
    }

    // 3. Location description
    const location = [order.city, order.address_details].filter(Boolean).join(" - ") || "غير محدد";

    // 4. Product type (join item names)
    const typeName = mergeOrderItems(order.items).map(item => item.name).filter(Boolean).join(" + ") || "عطور";

    // 5. Items count (sum of quantities)
    const itemsNumber = order.items?.reduce((sum, item) => sum + (item.quantity || 1), 0) || 1;

    // 6. Price — Al-Waseet wants the amount the courier COLLECTS. `order.price`
    // is already net of the discount (see lib/order-money), so the COD amount is
    // price + delivery_fee; subtracting discount_amount here deducted it twice.
    // The same door cash the label and the courier files use.
    const price = doorCashAmounts(order).collect;
    // A prepaid order legitimately collects 0 — the customer has already paid,
    // so rejecting 0 here would make prepaid orders unshippable. Any OTHER
    // order with nothing to collect is a data problem worth surfacing.
    const isPrepaidOrder = order.payment_status === "prepaid" || order.payment_status === "paid";
    if (price < 0 || (price === 0 && !isPrepaidOrder)) {
        errors.push(`Invalid price: ${price} (order.price=${order.price}, delivery_fee=${order.delivery_fee}, payment_status=${order.payment_status})`);
    }

    // 7. Replacement flag (refunds were refused above)
    const replacement: 0 | 1 = order.is_replacement ? 1 : 0;

    // 8. Customer name
    if (!contact.name || contact.name.trim().length === 0) {
        errors.push("Missing customer name");
    }

    if (errors.length > 0) {
        return { success: false, errors };
    }

    const body: WaseetCreateOrderBody = {
        client_name: contact.name,
        client_mobile: clientMobile,
        city_id: cityId!,
        region_id: regionId!,
        location,
        type_name: typeName,
        items_number: itemsNumber,
        price,
        package_size: defaultPackageSizeId,
        replacement,
    };

    if (clientMobile2) {
        body.client_mobile2 = clientMobile2;
    }

    if (order.notes) {
        body.merchant_notes = order.notes;
    }

    return { success: true, data: body };
}

// =============================================
// HELPERS
// =============================================

/**
 * Fetch city mappings from DB.
 */
export async function getCityMappings(): Promise<WaseetCityMapping[]> {
    const supabaseAdmin = createSupabaseServiceClient();
    const { data, error } = await supabaseAdmin
        .from("waseet_city_mappings")
        .select("*")
        .eq("is_active", true);

    if (error) {
        console.error("[Waseet] Failed to fetch city mappings:", error);
        return [];
    }

    return data || [];
}

/**
 * Get the default package size ID from cached settings.
 * Falls back to 1 if not configured.
 */
export async function getDefaultPackageSizeId(tenantId: string): Promise<number> {
    const supabaseAdmin = createSupabaseServiceClient();
    const { data } = await supabaseAdmin
        .from("app_settings")
        .select("value")
        .eq("key", "waseet_default_package_size")
        .eq("tenant_id", tenantId)
        .maybeSingle();

    return data?.value?.id ? Number(data.value.id) : 1;
}

/**
 * Test the Al-Waseet connection by calling /statuses.
 */
export async function testConnection(): Promise<WaseetApiResult<WaseetStatus[]>> {
    return fetchStatuses();
}

// =============================================
// LOCATION CATALOGUE SYNC
// =============================================

export interface LocationSyncResult {
    cities: number;
    regions: number;
    failedCities: number[];
    duplicates: number;
    districts: number;
    splitNames: number;
    municipalities: number;
    postalCodes: number;
    overrides: number;
    reviewPairs: number;
}

/** Al-Waseet's city and area lists: a reply of any other shape is refused, never half-saved. */
const waseetIdSchema = z.union([z.string().regex(/^\d+$/), z.number().int()]).transform(Number);
const citiesReplySchema = z.array(z.object({ id: waseetIdSchema, city_name: z.string().min(1) })).min(1);
const regionsReplySchema = z.array(z.object({ id: waseetIdSchema, region_name: z.string().min(1) }));

/** waseet_refresh_all's one row of counts; a step that found nothing may say null. */
const refreshAllSchema = z.array(z.object({
    districts: z.number().int().nullable(),
    split_names: z.number().int().nullable(),
    duplicates: z.number().int().nullable(),
    municipalities: z.number().int().nullable(),
    postal_codes: z.number().int().nullable(),
    overrides: z.number().int().nullable(),
    review_pairs: z.number().int().nullable(),
})).length(1);

/**
 * Refresh the local mirror of Al-Waseet's delivery destinations into
 * `waseet_cities` / `waseet_regions`.
 *
 * An Al-Waseet order can only be created with a `region_id` that exists in
 * their catalogue, so checkout reads the mirror instead of calling their API
 * per keystroke. Both source endpoints are unauthenticated, but they still
 * count against the 30-req/30s budget, hence the shared rate limiter.
 *
 * Rows are upserted, never deleted: an id that disappears upstream may still
 * be referenced by an order we already shipped.
 */
export async function syncLocationCatalog(triggeredBy = "manual"): Promise<WaseetApiResult<LocationSyncResult>> {
    const supabaseAdmin = createSupabaseServiceClient();

    const citiesResult = await waseetRequest<unknown>("citys", "GET", undefined, undefined, {
        requiresAuth: false,
        triggeredBy,
    });

    // Nothing is written until the city list is a real one: an HTML page, an
    // error or an empty list leaves every saved city and area as it was.
    if (!citiesResult.success) {
        return { success: false, error: citiesResult.error || "Al-Waseet returned no cities" };
    }
    const cities = citiesReplySchema.safeParse(citiesResult.data);
    if (!cities.success) {
        return { success: false, error: "Al-Waseet sent a city list of the wrong shape or an empty one" };
    }

    const cityRows = cities.data.map(c => ({
        id: c.id,
        name_ar: c.city_name,
        synced_at: new Date().toISOString(),
    }));

    const { error: cityError } = await supabaseAdmin
        .from("waseet_cities")
        .upsert(cityRows, { onConflict: "id" });

    if (cityError) {
        return { success: false, error: `Failed to upsert cities: ${cityError.message}` };
    }

    let regionCount = 0;
    const failedCities: number[] = [];

    for (const city of cityRows) {
        const regionsResult = await waseetRequest<unknown>("regions", "GET", { city_id: city.id }, undefined, {
            requiresAuth: false,
            triggeredBy,
        });
        const regions = regionsResult.success ? regionsReplySchema.safeParse(regionsResult.data) : null;

        if (!regions?.success) {
            failedCities.push(city.id);
            continue;
        }

        const regionRows = regions.data.map(r => ({
            id: r.id,
            city_id: city.id,
            name_ar: r.region_name,
            synced_at: new Date().toISOString(),
        }));

        if (regionRows.length === 0) continue;

        const { error: regionError } = await supabaseAdmin
            .from("waseet_regions")
            .upsert(regionRows, { onConflict: "id" });

        if (regionError) {
            failedCities.push(city.id);
            continue;
        }

        regionCount += regionRows.length;
    }

    // Name cleaning is done by generated columns, so it is already applied by
    // the time the upsert returns. Everything that looks across sibling rows
    // (districts, the un-glue pass, duplicates, municipalities, postal codes,
    // the review queue) and the manual overrides, which must come last, run
    // inside the database in their one correct order, as one call. It takes
    // about a minute: the function carries its own 4-minute statement timeout,
    // which the API applies instead of its 8-second default.
    const { data: refreshed, error: refreshError } = await supabaseAdmin.rpc("waseet_refresh_all");

    if (refreshError) {
        return { success: false, error: `Failed to rebuild districts and areas: ${refreshError.message}` };
    }

    const [counts] = refreshAllSchema.parse(refreshed);
    const data: LocationSyncResult = {
        cities: cityRows.length,
        regions: regionCount,
        failedCities,
        duplicates: counts.duplicates ?? 0,
        districts: counts.districts ?? 0,
        splitNames: counts.split_names ?? 0,
        municipalities: counts.municipalities ?? 0,
        postalCodes: counts.postal_codes ?? 0,
        overrides: counts.overrides ?? 0,
        reviewPairs: counts.review_pairs ?? 0,
    };

    // The cities that answered are saved and rebuilt; the rest keep their last
    // good areas. Still a failed run, so the job raises it.
    if (failedCities.length > 0) {
        return {
            success: false,
            error: `Al-Waseet areas failed for ${failedCities.length} of ${cityRows.length} cities; they keep their last good list`,
            data,
        };
    }

    return { success: true, data };
}

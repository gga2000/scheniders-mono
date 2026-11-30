import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/admin-supabase";
import { forbidden, requireAdminPermission } from "@/lib/api-auth";
import { staffRateLimit } from "@/lib/staff-rate-limit";
import { logAdminAction } from "@/lib/activity-logger";
import { hasPermission } from "@/lib/admin-permissions";
import { dayOf, trialClock } from "@/lib/baghdad-day";
import { everyRow } from "@/lib/every-row";
import { CUSTOMER_SHOP, CUSTOMER_SHOP_EMBEDDED } from "@/lib/customer-shops";
import { ON_TRIAL_FILTER } from "@/lib/effective-status";
import { CROSS_SITE_READ, isOwnPageRead } from "@/lib/same-origin";

const VALID_TYPES = ["merchants", "transactions", "trials"] as const;
const VALID_FORMATS = ["csv", "json"] as const;

type ExportType = (typeof VALID_TYPES)[number];
type ExportFormat = (typeof VALID_FORMATS)[number];

/**
 * A cell that starts with one of these, after any spaces or quote marks,
 * runs as a formula when the sheet is opened.
 */
const FORMULA_START = /^(?:[\s"]*[=+\-@]|[\t\r])/;
/**
 * A separator or a line break, then a formula character. A spreadsheet that
 * splits on ";" (the list separator in many locales) or a tab treats a quote
 * mark as a text qualifier only at the start of a cell, so it splits a quoted
 * value there too, and a line break inside one starts a new row: the part
 * after it is a cell of its own, and `x;=WEBSERVICE(…)` ran as a formula
 * (audit F-03). Every such spot gets the quote mark, not only the start.
 */
const FORMULA_AFTER_BREAK = /([;,\t\r\n][\s"]*)(?=[=+\-@])/g;
/** A value holding one of these is quoted whole, so a sheet that splits on "," keeps it one cell. */
const NEEDS_QUOTES = /[",;\t\n\r]/;
const PLAIN_NUMBER = /^[+-]?\d+(\.\d+)?$/;

function toCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text = String(value);
  let safe = text;
  // Names, notes and cities are typed by merchants. A quote mark before a
  // formula character makes the sheet show what follows as text. Numbers
  // (phones, amounts) are left as they are.
  if (typeof value === "string" && !PLAIN_NUMBER.test(text)) {
    safe = text.replace(FORMULA_AFTER_BREAK, "$1'");
    if (FORMULA_START.test(safe)) safe = `'${safe}`;
  }
  return NEEDS_QUOTES.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function toCSV(data: Record<string, unknown>[]): string {
  if (data.length === 0) return "";

  const headers = Object.keys(data[0]);
  const rows = data.map((row) => headers.map((key) => toCell(row[key])).join(","));

  return [headers.join(","), ...rows].join("\n");
}

/** Shop ids asked for in one read: each id goes into the request's address. */
const IDS_PER_READ = 200;

/** The shop columns every merchants file holds. */
const MERCHANT_COLUMNS = "id, business_name, slug, plan, status, city, contact_email, contact_phone, created_at";
/**
 * The same with each shop's wallet. Balances and totals charged and topped up
 * are billing data: like the ledger export, only a login that may change
 * balances gets them (audit F-07: support staff could export every shop's).
 */
const MERCHANT_WALLET_COLUMNS = `${MERCHANT_COLUMNS}, wallet(balance_iqd, total_charged_iqd, total_topped_up_iqd)`;

const walletSchema = z.object({
  balance_iqd: z.number(),
  total_charged_iqd: z.number(),
  total_topped_up_iqd: z.number(),
});

/**
 * A shop row as the merchants read answers it. The columns asked for depend
 * on the login, which the query's own row type cannot follow, so the rows are
 * checked here; `wallet` is there only when it was asked for.
 */
const merchantRowSchema = z.object({
  id: z.string(),
  business_name: z.string(),
  slug: z.string(),
  plan: z.string(),
  status: z.string(),
  city: z.string().nullable(),
  contact_email: z.string().nullable(),
  contact_phone: z.string().nullable(),
  created_at: z.string(),
  wallet: z.union([walletSchema, z.array(walletSchema)]).nullable().optional(),
});

/** What a file may hold for the login asking. */
interface ExportScope {
  /** Only these shops (the ones ticked on the Merchants page); every shop when left out. */
  ids?: readonly string[];
  /** The wallet columns: only for a login with adjust_balance. */
  wallet: boolean;
}

/** Every shop, or only the shops named in `ids`, with their wallets only when `wallet`. */
async function fetchMerchants(supabase: ReturnType<typeof createAdminClient>, { ids, wallet }: ExportScope) {
  const read = async (only?: readonly string[]) => {
    const rows = await everyRow<unknown>((from, to) => {
      let query = supabase
        .from("tenants")
        .select(wallet ? MERCHANT_WALLET_COLUMNS : MERCHANT_COLUMNS)
        // The demo store and prospect stores (lib/customer-shops) are no customers.
        .match(CUSTOMER_SHOP);
      if (only) query = query.in("id", [...only]);
      return query.order("created_at", { ascending: true }).order("id", { ascending: true }).range(from, to);
    });
    return z.array(merchantRowSchema).parse(rows);
  };

  let data: Awaited<ReturnType<typeof read>>;
  if (ids) {
    data = [];
    for (let start = 0; start < ids.length; start += IDS_PER_READ) {
      data.push(...(await read(ids.slice(start, start + IDS_PER_READ))));
    }
    // Each read is in order; the file is in one order, oldest shop first.
    data.sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
  } else {
    data = await read();
  }

  return data.map((row) => {
    const shop = {
      id: row.id,
      business_name: row.business_name,
      slug: row.slug,
      plan: row.plan,
      status: row.status,
      city: row.city,
      contact_email: row.contact_email,
      contact_phone: row.contact_phone,
      created_at: row.created_at,
    };
    if (!wallet) return shop;
    const shopWallet = Array.isArray(row.wallet) ? row.wallet[0] : row.wallet;
    return {
      ...shop,
      balance_iqd: shopWallet?.balance_iqd ?? 0,
      total_charged_iqd: shopWallet?.total_charged_iqd ?? 0,
      total_topped_up_iqd: shopWallet?.total_topped_up_iqd ?? 0,
    };
  });
}

async function fetchTransactions(supabase: ReturnType<typeof createAdminClient>) {
  const data = await everyRow((from, to) =>
    supabase
      .from("wallet_transactions")
      .select(
        "id, tenant_id, type, amount_iqd, balance_after_iqd, description, created_at, tenants!inner(business_name)"
      )
      // The demo store and prospect stores hold no real money (lib/customer-shops), as on Wallets.
      .match(CUSTOMER_SHOP_EMBEDDED)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to)
  );

  return data.map((row) => {
    const tenant = Array.isArray(row.tenants) ? row.tenants[0] : row.tenants;
    return {
      id: row.id,
      tenant_id: row.tenant_id,
      type: row.type,
      amount_iqd: row.amount_iqd,
      balance_after_iqd: row.balance_after_iqd,
      description: row.description,
      created_at: row.created_at,
      business_name: tenant?.business_name ?? "",
    };
  });
}

async function fetchTrials(supabase: ReturnType<typeof createAdminClient>) {
  const data = await everyRow((from, to) =>
    supabase
      .from("tenants")
      .select(
        "id, business_name, slug, plan, trial_ends_at, city, contact_email, created_at"
      )
      // On trial, paused or not: the shops Trials lists (lib/effective-status).
      .or(ON_TRIAL_FILTER)
      // A prospect store is "trial" until its lead signs up; it is no customer's trial.
      .match(CUSTOMER_SHOP)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, to)
  );

  const now = Date.now();

  // Baghdad calendar days, as on the Trials page: 0 ends today, below 0 ended.
  return data.map((row) => ({
    ...row,
    days_remaining: row.trial_ends_at ? trialClock(row.trial_ends_at, now).days : null,
  }));
}

/** GET /api/export?type=…&format=… — the whole list as a file. */
export async function GET(request: NextRequest) {
  // A GET that starts a file and logs it: only from the console's own pages.
  if (!isOwnPageRead(request.headers)) {
    return NextResponse.json({ error: CROSS_SITE_READ }, { status: 403 });
  }
  const auth = await requireAdminPermission(request, "export_data");
  if (auth instanceof NextResponse) return auth;

  const { searchParams } = request.nextUrl;

  const type = searchParams.get("type") as ExportType | null;
  const format = (searchParams.get("format") ?? "csv") as ExportFormat;

  if (!type || !VALID_TYPES.includes(type)) {
    return NextResponse.json(
      { error: `Invalid type. Must be one of: ${VALID_TYPES.join(", ")}` },
      { status: 400 }
    );
  }

  if (!VALID_FORMATS.includes(format)) {
    return NextResponse.json(
      { error: `Invalid format. Must be one of: ${VALID_FORMATS.join(", ")}` },
      { status: 400 }
    );
  }

  // The cross-store wallet ledger is billing data: same gate as
  // GET /api/billing, not just export_data.
  if (type === "transactions" && !hasPermission(auth.role, "adjust_balance")) {
    return forbidden("adjust_balance");
  }
  // Counted once the request is allowed, so a refused one costs no try.
  const limited = await staffRateLimit(auth.user.id, "export");
  if (limited) return limited;

  try {
    const data = await readExport(type, { wallet: hasPermission(auth.role, "adjust_balance") });
    await logAdminAction(auth, "export_data", { details: { type, format, rows: data.length } });
    return exportResponse(type, format, data);
  } catch (error) {
    return exportFailed(error);
  }
}

/**
 * The shops ticked on the Merchants page. Sent in the body: thousands of ids
 * do not fit in an address.
 */
const SelectedShopsSchema = z.object({
  type: z.literal("merchants"),
  format: z.enum(VALID_FORMATS).default("csv"),
  ids: z.array(z.string().uuid()).min(1).max(5000),
});

/** POST /api/export {type: "merchants", format, ids} — only the ticked shops, as a file. */
export async function POST(request: NextRequest) {
  const auth = await requireAdminPermission(request, "export_data");
  if (auth instanceof NextResponse) return auth;

  const parsed = SelectedShopsSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input", details: parsed.error.flatten() }, { status: 400 });
  }
  const limited = await staffRateLimit(auth.user.id, "export");
  if (limited) return limited;
  const { type, format } = parsed.data;
  const ids = [...new Set(parsed.data.ids)];
  try {
    const data = await readExport(type, { ids, wallet: hasPermission(auth.role, "adjust_balance") });
    await logAdminAction(auth, "export_data", {
      details: { type, format, rows: data.length, selected: ids.length },
    });
    return exportResponse(type, format, data);
  } catch (error) {
    return exportFailed(error);
  }
}

/** The rows of one export: only the given shops when ids are passed, wallets only when the scope allows. */
async function readExport(type: ExportType, scope: ExportScope): Promise<Record<string, unknown>[]> {
  const supabase = createAdminClient();
  switch (type) {
    case "merchants":
      return fetchMerchants(supabase, scope);
    case "transactions":
      return fetchTransactions(supabase);
    case "trials":
      return fetchTrials(supabase);
  }
}

function exportResponse(type: ExportType, format: ExportFormat, data: Record<string, unknown>[]) {
  const filename = `${type}_export_${dayOf(Date.now())}`;

  if (format === "json") {
    return NextResponse.json(data, {
      headers: {
        "Content-Disposition": `attachment; filename="${filename}.json"`,
      },
    });
  }

  // The byte-order mark tells Excel the file is UTF-8, so Arabic names open as typed.
  return new NextResponse(`\uFEFF${toCSV(data)}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}.csv"`,
    },
  });
}

function exportFailed(error: unknown) {
  console.error("Export API error:", error);
  return NextResponse.json({ error: "Failed to export data" }, { status: 500 });
}

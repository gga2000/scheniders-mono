import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { baghdadDate, LOCALE_COOKIE, pieceCheckPath, resolveVisitorLocale, type LocaleCode } from "@scheniders/shared";
import { toSectionTenant } from "@scheniders/sections/helpers/section-tenant";
import { resolveTenantWhatsapp, whatsappDigits } from "@scheniders/sections/helpers/whatsapp";
import { pieceCheckString } from "@scheniders/sections/piece-check/strings";
import { PRICE_LIST_FONTS } from "@scheniders/sections/price-list/fonts";
import { PieceAnswerView } from "@/components/piece-check/piece-answer-view";
import { PieceChecked } from "@/components/piece-check/piece-checked";
import { isQuietViewRequest } from "@/lib/draft-view";
import { PIECE_CODE_MAX, readPieceAnswer, shopChecksPieces } from "@/lib/piece-check";
import { currentVisitorKey } from "@/lib/price-tests";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import { requireStoreTenant } from "@/lib/route-guards";
import { storeDisplayName } from "@/lib/seo";
import type { Tenant } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Per caller address, per hour. A carrier puts many phones behind one; trying numbers one by one needs far more. */
const LOOKUPS_PER_CALLER_PER_HOUR = 120;

interface Props {
  params: Promise<{ tenant: string; code?: string[] }>;
  searchParams: Promise<{ n?: string | string[] }>;
}

async function visitorLocale(tenant: Tenant): Promise<LocaleCode> {
  return resolveVisitorLocale({
    enabledLocales: tenant.store_config_v2?.enabled_locales,
    defaultLocale: tenant.store_config_v2?.default_locale,
    cookieLocale: (await cookies()).get(LOCALE_COOKIE)?.value,
    acceptLanguage: (await headers()).get("accept-language"),
  });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const tenant = await requireStoreTenant((await params).tenant);
  return {
    title: { absolute: `${pieceCheckString("title", await visitorLocale(tenant))} · ${storeDisplayName(tenant)}` },
    robots: { index: false, follow: false },
  };
}

/**
 * «تأكد من قطعتك»: what a buyer sees after scanning the sticker on a piece, or
 * after typing the number on its box here (public.piece_by_code).
 */
export default async function PieceCheckPage({ params, searchParams }: Props) {
  const { tenant: tenantParam, code: segments } = await params;
  const tenant = await requireStoreTenant(tenantParam);
  const requestHeaders = await headers();
  const checkPath = `${requestHeaders.get("x-store-base") ?? `/s/${tenantParam}`}${pieceCheckPath()}`;

  const typed = [(await searchParams).n ?? ""].flat()[0].trim().slice(0, PIECE_CODE_MAX);
  if (typed) redirect(`${checkPath}/${encodeURIComponent(typed)}`);
  const code = decodeSegments(segments ?? []);
  if (!code && !(await shopChecksPieces(tenant.id))) notFound();

  const locale = await visitorLocale(tenant);
  const lookup = code ? await lookUp(tenant.id, code, clientIp(requestHeaders)) : null;
  const phone = resolveTenantWhatsapp(tenant);
  const merchantView = Boolean(tenant.is_draft_view) || (await isQuietViewRequest());

  return (
    <main className="mx-auto min-h-dvh max-w-[520px]">
      {lookup?.state === "sold" && !merchantView && <PieceChecked tenantId={tenant.id} code={code} />}
      <PieceAnswerView
        lookup={lookup}
        code={code}
        locale={locale}
        today={baghdadDate(new Date().getTime())}
        shop={{ name: storeDisplayName(tenant), logo: toSectionTenant(tenant, tenant.store_config_v2?.brand_kit?.identity).branding.logo_url ?? null }}
        fontClass={PRICE_LIST_FONTS.menu}
        formAction={checkPath}
        askHref={phone && code ? `https://wa.me/${whatsappDigits(phone)}?text=${encodeURIComponent(pieceCheckString("askMessage", locale, { number: code }))}` : null}
      />
    </main>
  );
}

async function lookUp(tenantId: string, code: string, ip: string) {
  const room = await consumeRateLimit(`piece-check:look:${tenantId}:${ip}`, LOOKUPS_PER_CALLER_PER_HOUR, 3600, "fail-open");
  return room.allowed ? readPieceAnswer(tenantId, code, (await currentVisitorKey()) ?? ip) : ({ state: "busy" } as const);
}

/** The number in the address: one a box carries may hold a slash. A broken escape is no number of the shop's. */
function decodeSegments(segments: string[]): string {
  const raw = segments.join("/");
  try {
    return decodeURIComponent(raw).trim();
  } catch {
    return raw;
  }
}

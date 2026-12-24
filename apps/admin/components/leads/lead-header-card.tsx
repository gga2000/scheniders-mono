"use client";

import { Edit3, ExternalLink, MessageCircle, Phone, PhoneOff, StickyNote, Store, TrendingUp } from "lucide-react";
import { PlatformChip } from "@/components/leads/lead-chips";
import { leadPageLink } from "@/components/leads/lead-next-step";
import { leadPhone, toIntlIraqi } from "@/components/leads/lead-phone";
import { formatCount } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  LEAD_PRIORITY_CONFIG,
  LEAD_PRIORITY_UI,
  LEAD_STATUS_CONFIG,
  LEAD_STATUS_UI,
  LEAD_TIER_CONFIG,
  LEAD_TIER_UI,
  PLATFORM_CONFIG,
  type Lead,
} from "@/types/leads";

const BUTTON = "inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-[13px] font-semibold transition-colors";
const OUTLINE = cn(BUTTON, "border border-[var(--card-border)] text-foreground hover:bg-foreground/5");
const WHATSAPP = cn(BUTTON, "bg-emerald-700 text-white hover:bg-emerald-800");
/** The rarer steps, one size down, under the ways to reach the lead. */
const SMALL = cn(OUTLINE, "h-9 px-3");

interface LeadHeaderCardProps {
  lead: Lead;
  onEdit: () => void;
  onAddNote: () => void;
  /** Absent once the store is built. */
  onBuildStore?: () => void;
  /** Absent until the lead can be converted. */
  onConvert?: () => void;
}

/** Who the lead is, and every way to reach them; then the page's other steps. */
export function LeadHeaderCard({ lead, onEdit, onAddNote, onBuildStore, onConvert }: LeadHeaderCardProps) {
  const phone = lead.contact_via_dm ? null : leadPhone(lead);
  const whatsapp = phone ? toIntlIraqi(phone) : null;
  const page = leadPageLink(lead);
  const statusUi = LEAD_STATUS_UI[lead.status];
  // A referral, a cold call or a website has no platform to name: it is simply their page.
  const named = !["website", "referral", "cold_call", "other"].includes(lead.platform);
  const pageLabel = named ? `${PLATFORM_CONFIG[lead.platform].label} page` : "Their page";
  return (
    <section aria-label="The lead" className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between lg:gap-6">
        <div className="flex min-w-0 items-start gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-foreground/10 text-2xl font-bold text-foreground" aria-hidden>
            {lead.merchant_name.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h1 className="name-dir line-clamp-2 text-[22px] font-bold leading-tight text-foreground" title={lead.merchant_name}>
              {lead.merchant_name}
            </h1>
            {lead.management_name && (
              <p className="name-dir mt-0.5 truncate text-sm text-[var(--muted)]" title={lead.management_name}>
                {lead.management_name}
              </p>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <PlatformChip platform={lead.platform} />
              <span className="text-[13px] font-semibold tabular-nums text-foreground">{formatCount(lead.follower_count)} followers</span>
              <span className="rounded-full px-2.5 py-0.5 text-[13px] font-semibold" style={{ backgroundColor: statusUi.soft, color: statusUi.solid }}>
                {LEAD_STATUS_CONFIG[lead.status].label}
              </span>
              <span className="rounded-full px-2.5 py-0.5 text-[13px] font-semibold" style={{ backgroundColor: LEAD_TIER_UI[lead.tier].soft, color: LEAD_TIER_UI[lead.tier].solid }}>
                {LEAD_TIER_CONFIG[lead.tier].label}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-foreground/[0.06] px-2.5 py-0.5 text-[13px] font-semibold text-foreground" title="Priority">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: LEAD_PRIORITY_UI[lead.priority] }} aria-hidden />
                {LEAD_PRIORITY_CONFIG[lead.priority].label}
              </span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-col gap-2 lg:items-end">
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            {phone ? (
              <a href={`tel:${phone}`} className={OUTLINE} title={`Call ${phone}`}>
                <Phone className="h-4 w-4" aria-hidden />
                Call
                <span className="font-medium tabular-nums">{phone}</span>
              </a>
            ) : (
              <span className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-dashed border-[var(--card-border)] px-3.5 text-[13px] text-foreground/70">
                <PhoneOff className="h-4 w-4" aria-hidden />
                {lead.contact_via_dm ? "Direct messages only, no phone" : "No phone yet, add it with Edit"}
              </span>
            )}
            {whatsapp && (
              <a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noopener noreferrer" className={WHATSAPP}>
                <MessageCircle className="h-4 w-4" aria-hidden />
                WhatsApp
              </a>
            )}
            {page && (
              <a href={page} target="_blank" rel="noopener noreferrer" className={OUTLINE} title={page}>
                <ExternalLink className="h-4 w-4" aria-hidden />
                {pageLabel}
              </a>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            {onConvert && (
              <button type="button" onClick={onConvert} className={SMALL}>
                <TrendingUp className="h-4 w-4" aria-hidden />
                Convert
              </button>
            )}
            {onBuildStore && (
              <button type="button" onClick={onBuildStore} className={SMALL}>
                <Store className="h-4 w-4" aria-hidden />
                Build store
              </button>
            )}
            <button type="button" onClick={onEdit} className={SMALL}>
              <Edit3 className="h-4 w-4" aria-hidden />
              Edit
            </button>
            <button type="button" onClick={onAddNote} className={SMALL}>
              <StickyNote className="h-4 w-4" aria-hidden />
              Add note
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

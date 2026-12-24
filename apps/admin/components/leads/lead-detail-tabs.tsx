"use client";

import { useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { PLATFORM_CONFIG, uiHue } from "@/types/leads";
import type { Lead, UiHue } from "@/types/leads";
import { PlatformLogo } from "@/components/leads/lead-chips";
import { governorateName } from "@/lib/all-stores";
import {
  Phone,
  MessageCircle,
  MapPin,
  TrendingUp,
  Users,
  Star,
  ExternalLink,
  Copy,
  Store,
  Globe,
  Building2,
  Mail,
} from "lucide-react";
import { formatCount, formatDay, formatWhen } from "@/lib/format";
import { storeAddress } from "@scheniders/shared/store-address";

/** A fact and its value side by side, so the eye does not cross the whole card. */
const FACT = "grid grid-cols-[140px_minmax(0,1fr)] items-baseline gap-3";

/** An average nobody filled in is not a zero. */
const filled = (n: number) =>
  n > 0 ? formatCount(n) : <span className="text-sm font-normal text-[var(--muted)]">Not filled</span>;

// ── Helpers ────────────────────────────────────────────────────────────

export function daysBetween(from: string, to: Date = new Date()): number {
  return Math.floor((to.getTime() - new Date(from).getTime()) / 86_400_000);
}

export function stalenessColor(dateStr: string | null | undefined): string {
  if (!dateStr) return "var(--ink-red)"; // red - never contacted
  const days = daysBetween(dateStr);
  if (days <= 3) return "var(--ink-green)"; // green
  if (days <= 7) return "var(--ink-amber)"; // amber
  return "var(--ink-red)"; // red
}

// ── Score Breakdown Keys ───────────────────────────────────────────────

export const SCORE_KEYS: { key: keyof Lead["score_breakdown"]; label: string; color: string }[] = [
  { key: "followers", label: "Followers", color: "#60A5FA" },
  { key: "engagement", label: "Engagement", color: "#34D399" },
  { key: "orders", label: "Orders", color: "#F59E0B" },
  { key: "contact", label: "Contact", color: "#A78BFA" },
  { key: "platform", label: "Platform", color: "#F97316" },
  { key: "responsiveness", label: "Responsiveness", color: "#EC4899" },
  { key: "store", label: "Store", color: "#06B6D4" },
];

// ═══════════════════════════════════════════════════════════════════════
// Tab Content Components
// ═══════════════════════════════════════════════════════════════════════

// ── Overview Tab ───────────────────────────────────────────────────────

export function OverviewContent({ lead }: { lead: Lead }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* Contact Info */}
      <div className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl p-5">
        <h3 className="text-sm font-bold text-[var(--foreground)] mb-4 flex items-center gap-2">
          <Phone className="w-4 h-4 text-[var(--muted)]" />
          Contact
        </h3>
        <div className="space-y-3">
          {lead.contact_via_dm && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-violet-500/12 text-[var(--ink-violet)]">
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span className="text-xs font-semibold">Direct messages only — no phone on file</span>
            </div>
          )}
          {lead.website_url && (
            <div className={FACT}>
              <span className="text-xs text-[var(--muted)]">Website</span>
              <a
                href={lead.website_url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-sm font-medium text-foreground hover:underline min-w-0 truncate"
              >
                <Globe className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate" title={lead.website_url.replace(/^https?:\/\//, "")}>{lead.website_url.replace(/^https?:\/\//, "")}</span>
              </a>
            </div>
          )}
          {lead.email && (
            <div className={FACT}>
              <span className="text-xs text-[var(--muted)]">Email</span>
              <a
                href={`mailto:${lead.email}`}
                className="flex items-center gap-1 text-sm font-medium text-[var(--foreground)] hover:text-foreground transition-colors min-w-0 truncate"
              >
                <Mail className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate" title={lead.email}>{lead.email}</span>
              </a>
            </div>
          )}
          {lead.page_phone && (
            <div className={FACT}>
              <span className="text-xs text-[var(--muted)]">Page Phone</span>
              <a
                href={`tel:${lead.page_phone}`}
                className="text-sm font-medium text-[var(--foreground)] hover:text-foreground transition-colors"
              >
                {lead.page_phone}
              </a>
            </div>
          )}
          {lead.phone_numbers?.length > 0 && (
            <div>
              <span className="text-xs text-[var(--muted)] block mb-2">Additional Numbers</span>
              {lead.phone_numbers.map((pn, i) => (
                <div key={i} className={cn(FACT, "py-1")}>
                  <span className="text-xs text-[var(--muted)]">{pn.title}</span>
                  <a
                    href={`tel:${pn.number}`}
                    className="text-sm font-medium text-[var(--foreground)] hover:text-foreground transition-colors"
                  >
                    {pn.number}
                  </a>
                </div>
              ))}
            </div>
          )}
          {lead.management_info && (
            <div className={FACT}>
              <span className="text-xs text-[var(--muted)]">Management Info</span>
              <p className="name-dir text-sm text-[var(--foreground)]">{lead.management_info}</p>
            </div>
          )}
          {!lead.contact_via_dm &&
            !lead.website_url &&
            !lead.email &&
            !lead.page_phone &&
            !lead.phone_numbers?.length &&
            !lead.management_info && (
              <p className="text-sm text-[var(--muted)] italic">No phone, email or website yet</p>
            )}
        </div>
      </div>

      {/* Location */}
      <div className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl p-5">
        <h3 className="text-sm font-bold text-[var(--foreground)] mb-4 flex items-center gap-2">
          <MapPin className="w-4 h-4 text-[var(--muted)]" />
          Location
        </h3>
        <div className="space-y-3">
          {lead.is_online_only ? (
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-violet-500/12 text-[var(--ink-violet)]">
              <Globe className="w-4 h-4 shrink-0" />
              <span className="text-xs font-semibold">Online shop only — no physical location</span>
            </div>
          ) : (
            <>
              {lead.city && (
                <div className={FACT}>
                  <span className="text-xs text-[var(--muted)]">City</span>
                  <span className="name-dir text-sm font-medium text-[var(--foreground)]">{lead.city}</span>
                </div>
              )}
              {lead.address && (
                <div className={FACT}>
                  <span className="text-xs text-[var(--muted)]">Address</span>
                  <span className="name-dir text-sm font-medium text-[var(--foreground)]">{lead.address}</span>
                </div>
              )}
              {lead.governorate_code && (
                <div className={FACT}>
                  <span className="text-xs text-[var(--muted)]">Governorate</span>
                  <span className="text-sm font-medium text-[var(--foreground)]">{governorateName(lead.governorate_code, "en")}</span>
                </div>
              )}
              {!lead.city && !lead.address && !lead.governorate_code && !lead.branches?.length && (
                <p className="text-sm text-[var(--muted)] italic">No address yet</p>
              )}

              {lead.branches?.length > 0 && (
                <div className="pt-1 space-y-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--muted)]">
                    <Building2 className="w-3.5 h-3.5" />
                    Branches ({lead.branches.length})
                  </span>
                  {lead.branches.map((branch, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-[var(--card-border)] bg-black/[0.02] dark:bg-white/[0.02] p-3"
                    >
                      <p className="text-sm font-semibold text-[var(--foreground)]">
                        {branch.name || `Branch ${i + 1}`}
                      </p>
                      {(branch.city || branch.address) && (
                        <p className="text-xs text-[var(--muted)] mt-0.5">
                          {[branch.city, branch.address].filter(Boolean).join(" · ")}
                        </p>
                      )}
                      {branch.phones?.length > 0 && (
                        <div className="mt-1.5 space-y-0.5">
                          {branch.phones.map((pn, pi) => (
                            <div key={pi} className={FACT}>
                              <span className="text-xs text-[var(--muted)]">{pn.title || "Phone"}</span>
                              <a
                                href={`tel:${pn.number}`}
                                className="text-sm font-medium text-[var(--foreground)] hover:text-foreground transition-colors font-mono"
                              >
                                {pn.number}
                              </a>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Social Metrics */}
      <div className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl p-5">
        <h3 className="text-sm font-bold text-[var(--foreground)] mb-4 flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-[var(--muted)]" />
          Their page, on average
        </h3>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <span className="text-xs text-[var(--muted)] block">Average views</span>
            <span className="text-lg font-bold text-[var(--foreground)]">{filled(lead.avg_view_count)}</span>
          </div>
          <div>
            <span className="text-xs text-[var(--muted)] block">Average likes</span>
            <span className="text-lg font-bold text-[var(--foreground)]">{filled(lead.avg_like_count)}</span>
          </div>
          <div>
            <span className="text-xs text-[var(--muted)] block">Average comments</span>
            <span className="text-lg font-bold text-[var(--foreground)]">{filled(lead.avg_comments_count)}</span>
          </div>
          {lead.avg_order_count > 0 && (
            <div>
              <span className="text-xs text-[var(--muted)] block">Orders a day, typed by hand</span>
              <span className="text-lg font-bold text-[var(--foreground)]">{formatCount(lead.avg_order_count)}</span>
            </div>
          )}
        </div>
      </div>

      {/* Tags */}
      <div className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl p-5">
        <h3 className="text-sm font-bold text-[var(--foreground)] mb-4 flex items-center gap-2">
          <Star className="w-4 h-4 text-[var(--muted)]" />
          Tags
        </h3>
        {lead.tags?.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {lead.tags.map((tag) => (
              <span
                key={tag}
                className="px-3 py-1 rounded-full text-xs font-medium bg-foreground/10 text-foreground border border-foreground/20"
              >
                {tag}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-sm text-[var(--muted)] italic">No tags</p>
        )}
      </div>

      {/* Source Info */}
      <div className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl p-5">
        <h3 className="text-sm font-bold text-[var(--foreground)] mb-4 flex items-center gap-2">
          <Globe className="w-4 h-4 text-[var(--muted)]" />
          Where they came from
        </h3>
        <div className="space-y-3">
          {lead.source_campaign && (
            <div className={FACT}>
              <span className="text-xs text-[var(--muted)]">Campaign</span>
              <span className="text-sm font-medium text-[var(--foreground)]">{lead.source_campaign}</span>
            </div>
          )}
          {lead.source_medium && (
            <div className={FACT}>
              <span className="text-xs text-[var(--muted)]">Came through</span>
              <span className="text-sm font-medium text-[var(--foreground)]">{lead.source_medium}</span>
            </div>
          )}
          {lead.source_referrer && (
            <div className={FACT}>
              <span className="text-xs text-[var(--muted)]">Referrer</span>
              <span className="text-sm font-medium text-[var(--foreground)] min-w-0 truncate" title={lead.source_referrer}>{lead.source_referrer}</span>
            </div>
          )}
          {!lead.source_campaign && !lead.source_medium && !lead.source_referrer && (
            <p className="text-sm text-[var(--muted)] italic">Not filled</p>
          )}
        </div>
      </div>

      {/* Who and when */}
      <div className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl p-5">
        <h3 className="text-sm font-bold text-[var(--foreground)] mb-4 flex items-center gap-2">
          <Users className="w-4 h-4 text-[var(--muted)]" />
          Who and when
        </h3>
        <div className="space-y-3">
          <div className={FACT}>
            <span className="text-xs text-[var(--muted)]">Assigned To</span>
            <span className="text-sm font-medium text-[var(--foreground)]">
              {lead.assigned_user?.display_name ?? lead.assigned_user?.email ?? "Unassigned"}
            </span>
          </div>
          <div className={FACT}>
            <span className="text-xs text-[var(--muted)]">Last Contacted</span>
            <span className="flex items-center gap-2 text-sm font-medium">
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: stalenessColor(lead.last_contacted_at) }}
              />
              <span className="text-[var(--foreground)]">{lead.last_contacted_at ? formatWhen(lead.last_contacted_at) : "Never"}</span>
            </span>
          </div>
          <div className={FACT}>
            <span className="text-xs text-[var(--muted)]">Next Follow-up</span>
            <span className="flex items-center gap-2 text-sm font-medium">
              {lead.next_follow_up_at ? (
                <>
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{
                      backgroundColor:
                        new Date(lead.next_follow_up_at) < new Date() ? "var(--ink-red)" : "var(--ink-green)",
                    }}
                  />
                  <span className="text-[var(--foreground)]">
                    {formatDay(lead.next_follow_up_at)}
                  </span>
                </>
              ) : (
                <span className="text-[var(--muted)] italic">Not scheduled</span>
              )}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Social Tab ─────────────────────────────────────────────────────────

export function SocialContent({
  socialLinks,
}: {
  socialLinks: { id: string; platform: string; url: string; username: string | null; follower_count: number }[];
}) {
  if (!socialLinks?.length) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-[var(--muted)]">
        <Globe className="w-10 h-10 mb-3" />
        <p className="text-sm font-semibold">No social links added</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {socialLinks.map((link) => {
        const cfg = PLATFORM_CONFIG[link.platform as keyof typeof PLATFORM_CONFIG];
        return (
          <div
            key={link.id}
            className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl p-5"
          >
            <div className="flex items-center gap-3 mb-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-foreground/[0.05]">
                <PlatformLogo platform={link.platform} />
              </div>
              <div>
                <p className="text-sm font-bold text-[var(--foreground)]">
                  {cfg?.label ?? link.platform}
                </p>
                {link.username && (
                  <p className="text-xs text-[var(--muted)]">@{link.username}</p>
                )}
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-[var(--muted)]">
                {formatCount(link.follower_count)} followers
              </span>
              <a
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-xs font-medium text-foreground hover:underline"
              >
                Visit <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Competitors Tab ────────────────────────────────────────────────────

export function CompetitorsContent({
  competitors,
}: {
  competitors: {
    id: string;
    relationship_type: string;
    notes: string | null;
    competitor_lead?: { id: string; merchant_name: string; follower_count: number; tier: string } | null;
    competitor_tenant?: { id: string; business_name: string; slug: string } | null;
  }[];
}) {
  const relationshipHue: Record<string, UiHue> = {
    direct: uiHue("red"),
    indirect: uiHue("amber"),
    substitute: uiHue("blue"),
  };

  return (
    <div className="space-y-4">
      {competitors.length > 0 && (
        <h3 className="text-sm font-bold text-[var(--foreground)]">
          Competitors ({competitors.length})
        </h3>
      )}

      {competitors.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-[var(--muted)]">
          <Building2 className="w-10 h-10 mb-3" />
          <p className="text-sm font-semibold">No competitors linked</p>
        </div>
      ) : (
        <div className="space-y-3">
          {competitors.map((comp) => {
            const name =
              comp.competitor_lead?.merchant_name ??
              comp.competitor_tenant?.business_name ??
              "Unknown";
            const hue = relationshipHue[comp.relationship_type] ?? uiHue("slate");

            return (
              <div
                key={comp.id}
                className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl p-4 flex items-center justify-between"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-foreground/10 flex items-center justify-center text-foreground font-bold text-sm">
                    {name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="name-dir text-sm font-bold text-[var(--foreground)]">{name}</p>
                    {comp.notes && (
                      <p className="text-xs text-[var(--muted)] mt-0.5 line-clamp-1">
                        {comp.notes}
                      </p>
                    )}
                  </div>
                </div>
                <span
                  className="px-2.5 py-1 rounded-full text-xs font-bold capitalize"
                  style={{ backgroundColor: hue.soft, color: hue.solid }}
                >
                  {comp.relationship_type}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Store Tab ──────────────────────────────────────────────────────────

/** `onBuildStore` opens the build form; without it (no form here) the button is left out. */
export function StoreContent({ lead, onBuildStore }: { lead: Lead; onBuildStore?: () => void }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!lead.prospect_tenant_id) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-[var(--muted)]">
        <Store className="w-10 h-10 mb-3" />
        <p className="text-lg font-bold text-[var(--foreground)] mb-2">No store built yet</p>
        <p className="text-sm text-[var(--muted)] mb-6 max-w-sm text-center">
          Build a prospect store to showcase what their online presence could look like.
        </p>
        {onBuildStore && (
          <button
            type="button"
            onClick={onBuildStore}
            className="flex items-center gap-2 px-6 py-3 rounded-xl bg-foreground text-background text-sm font-bold hover:opacity-90 transition-all shadow-sm"
          >
            <Store className="w-4 h-4" />
            Build Store
          </button>
        )}
      </div>
    );
  }

  const storeUrl = `/merchants/${lead.prospect_tenant_id}`;
  // The store's own address, which a prospect can open; the shop page link is for staff.
  const address = lead.prospect_tenant?.slug ? storeAddress(lead.prospect_tenant.slug) : null;

  return (
    <div className="space-y-4">
      {/* Store Info Card */}
      <div className="bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl p-5">
        <h3 className="text-sm font-bold text-[var(--foreground)] mb-4 flex items-center gap-2">
          <Store className="w-4 h-4 text-[var(--muted)]" />
          Their shop
        </h3>
        <div className="space-y-3">
          <div className={FACT}>
            <span className="text-xs text-[var(--muted)]">Shop</span>
            <Link href={storeUrl} className="name-dir text-sm font-medium text-foreground hover:underline">
              {lead.prospect_tenant?.business_name ?? lead.merchant_name}
            </Link>
          </div>
          {lead.store_built_at && (
            <div className={FACT}>
              <span className="text-xs text-[var(--muted)]">Built</span>
              <span className="text-sm font-medium text-[var(--foreground)]">
                {formatDay(lead.store_built_at)}
              </span>
            </div>
          )}
          {address && (
            <div className={FACT}>
              <span className="text-xs text-[var(--muted)]">Web address</span>
              <span className="flex flex-wrap items-center gap-3">
                <a
                  href={`https://${address}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1 text-sm font-medium text-foreground hover:underline"
                >
                  {address} <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  onClick={() => handleCopy(`https://${address}`)}
                  className={cn(
                    "flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors",
                    copied
                      ? "border-emerald-500/30 bg-emerald-500/10 text-[var(--ink-green)]"
                      : "border-[var(--card-border)] text-foreground hover:bg-foreground/5",
                  )}
                >
                  <Copy className="h-3.5 w-3.5" />
                  {copied ? "Copied" : "Copy link"}
                </button>
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

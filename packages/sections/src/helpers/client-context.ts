// =====================================================================
// Client section context: what crosses to the browser
// =====================================================================
// A section whose render is a client component gets `withClientContext`
// around it in its definition, so RenderSection's full context is cut down
// to ClientSectionContext on the server before React serialises it into
// the page (see the type for why). Server-safe: no hooks, no "use client".
// =====================================================================

import { createElement, type ComponentType } from "react";
import type { ClientSectionContext, SectionRenderContext } from "../_types";

/** The context without the catalogue lists; optional fields stay absent
 *  when unset, so nothing extra is serialised. */
export function toClientContext(ctx: SectionRenderContext): ClientSectionContext {
  const client: ClientSectionContext = { tenant: ctx.tenant, runtime: ctx.runtime };
  if (ctx.product !== undefined) client.product = ctx.product;
  if (ctx.category !== undefined) client.category = ctx.category;
  if (ctx.max_discount_percent !== undefined) client.max_discount_percent = ctx.max_discount_percent;
  if (ctx.public_stats !== undefined) client.public_stats = ctx.public_stats;
  return client;
}

/** A section render that hands its client component only the client
 *  context. The client component is referenced, never inspected: on the
 *  server it is a client reference, and reading a property off it throws. */
export function withClientContext<P>(
  Render: ComponentType<{ props: P; ctx: ClientSectionContext }>,
): ComponentType<{ props: P; ctx: SectionRenderContext }> {
  return function ClientSection({ props, ctx }: { props: P; ctx: SectionRenderContext }) {
    return createElement(Render, { props, ctx: toClientContext(ctx) });
  };
}

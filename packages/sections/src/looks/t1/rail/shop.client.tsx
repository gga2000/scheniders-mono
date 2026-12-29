"use client";

import type { LocaleCode } from "@scheniders/shared";
import type { LookFooterProps, LookHeaderProps } from "../../types";
import { useMarkedSize } from "../../t7/my-size";
import { ShopFooter, ShopHeader } from "../shop.client";
import { RailShopStyle } from "./skin";
import { railWord } from "./words";

/** The length she found on the row of women, named wherever the shop lists
 *  its sizes: a longer tag on the product page, where it hangs below its row
 *  without moving the rod of the next one. Never chosen for her. */
function MyLength({ tenantId, locale }: { tenantId: string; locale: LocaleCode }) {
  const size = useMarkedSize(tenantId);
  if (!size) return null;
  const at = `[data-value="${size}"]`;
  return (
    <style data-my-size="">
      {`.t1-opts .t1-opt${at}{--tall:4.875rem;min-height:4.875rem}[data-piece-stage=rail] .t1-opts:has(${at}){margin-bottom:1.75rem}[data-piece-stage=rail] .t1-opt${at}{margin-bottom:-1.125rem}.t1-opt${at}>bdi::after{content:"${railWord("yours", locale)}";display:inline-block;width:100%;font-family:var(--bk-font-body);font-size:.6875rem;font-weight:700;line-height:1.2}[data-card-sizes]>${at}{font-weight:800;text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:.25em}`}
    </style>
  );
}

export function RailHeader(p: LookHeaderProps) {
  return (
    <>
      <ShopHeader {...p} Style={RailShopStyle} her />
      <MyLength tenantId={p.ctx.tenant.id} locale={p.ctx.runtime.locale} />
    </>
  );
}
export const RailFooter = (p: LookFooterProps) => <ShopFooter {...p} Style={RailShopStyle} her />;

"use client";

import type { LookFooterProps } from "../../types";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { FooterExtras } from "../shell/footer-extras";
import { footerData } from "../shell/footer-data";
import { ShopName } from "../shell/shop-name";
import { t4String } from "../shell/strings";

/** A scalloped paper doily with the shop's name as large as it goes. */
export function SiniyaFooter(props: LookFooterProps) {
  const f = footerData(props);
  return (
    <footer className={cn("t4s-foot", f.rtl && "[direction:rtl]")}>
      <ShopName as="p" place="foot" name={f.name} />
      {f.tagline && <p className="t4s-foot-tag">{f.tagline}</p>}
      <nav className="t4s-foot-links">
        {f.columns.flatMap((c) => c.links).map((l) => (
          <StoreLink key={l.href} href={l.href}>
            {l.label}
          </StoreLink>
        ))}
      </nav>
      <div className="t4s-foot-contact">
        {f.phone && (
          <a href={f.phone.href}>
            <bdi className="tabular-nums">{f.phone.text}</bdi>
          </a>
        )}
        {f.whatsappHref && (
          <a href={f.whatsappHref} target="_blank" rel="noopener noreferrer">
            {t4String("whatsapp", f.locale)}
          </a>
        )}
        {f.address.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
      <FooterExtras data={f} />
      <p className="t4s-foot-rights">{f.rights}</p>
    </footer>
  );
}

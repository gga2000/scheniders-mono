"use client";

import type { LookFooterProps } from "../../types";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { FooterExtras } from "../shell/footer-extras";
import { footerData } from "../shell/footer-data";
import { t4String } from "../shell/strings";

/** A book's last page: the name, what the shop is, how to reach and pay it,
 *  all set on the middle line. */
export function DaftarFooter(props: LookFooterProps) {
  const f = footerData(props);
  return (
    <footer className={cn("t4n-foot", f.rtl && "[direction:rtl]")}>
      <div className="t4n-foot-in">
        <h2>{f.name}</h2>
        {f.tagline && <p className="t4n-foot-say">{f.tagline}</p>}
        <div className="t4n-foot-lines">
          <p>{t4String("on_delivery", f.locale)}</p>
          {f.phone && (
            <a href={f.phone.href}>
              <bdi>{f.phone.text}</bdi>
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
        <div className="t4n-foot-cols">
          {f.columns.map((col) => (
            <div key={col.heading}>
              <h3>{col.heading}</h3>
              {col.links.map((l) => (
                <StoreLink key={l.href} href={l.href}>
                  {l.label}
                </StoreLink>
              ))}
            </div>
          ))}
        </div>
        <FooterExtras data={f} />
        <p className="t4n-foot-rights">{f.rights}</p>
      </div>
    </footer>
  );
}

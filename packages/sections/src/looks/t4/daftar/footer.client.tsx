"use client";

import type { LookFooterProps } from "../../types";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { FooterExtras } from "../shell/footer-extras";
import { footerData } from "../shell/footer-data";
import { t4String } from "../shell/strings";

/** The notebook closed: its cover, the taped spine and the name label
 *  filled in with the shop's own details. */
export function DaftarFooter(props: LookFooterProps) {
  const f = footerData(props);
  return (
    <footer className={cn("t4n-foot", f.rtl && "[direction:rtl]")}>
      <div className="t4n-foot-in">
        <div className="t4n-foot-top">
          <div>
            <dl className="t4n-label">
              <div>
                <dt>{t4String("shop_name", f.locale)}</dt>
                <dd>{f.name}</dd>
              </div>
              {f.address.length > 0 && (
                <div>
                  <dt>{t4String("address", f.locale)}</dt>
                  <dd>{f.address.join("، ")}</dd>
                </div>
              )}
              {f.phone && (
                <div>
                  <dt>{t4String("phone", f.locale)}</dt>
                  <dd>
                    <a href={f.phone.href}>
                      <bdi className="tabular-nums">{f.phone.text}</bdi>
                    </a>
                  </dd>
                </div>
              )}
              <div>
                <dt>{t4String("payment", f.locale)}</dt>
                <dd>{t4String("on_delivery", f.locale)}</dd>
              </div>
            </dl>
            {f.tagline && <p className="t4n-foot-tag">{f.tagline}</p>}
            {f.whatsappHref && (
              <a href={f.whatsappHref} className="t4n-foot-wa" target="_blank" rel="noopener noreferrer">
                {t4String("whatsapp", f.locale)}
              </a>
            )}
          </div>
          <div className="t4n-foot-cols">
            {f.columns.map((col) => (
              <div key={col.heading}>
                <h3>{col.heading}</h3>
                <ul>
                  {col.links.map((l) => (
                    <li key={l.href}>
                      <StoreLink href={l.href}>{l.label}</StoreLink>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <FooterExtras data={f} />
        <p className="t4n-foot-rights">{f.rights}</p>
      </div>
    </footer>
  );
}

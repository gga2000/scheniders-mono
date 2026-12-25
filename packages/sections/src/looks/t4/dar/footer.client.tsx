"use client";

import type { LookFooterProps } from "../../types";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { FooterExtras } from "../shell/footer-extras";
import { footerData } from "../shell/footer-data";
import { ShopName } from "../shell/shop-name";
import { t4String } from "../shell/strings";
import { HouseLine } from "./house-line";

/** Evening: the page ends outside, on the street, with the lights on. */
export function DarFooter(props: LookFooterProps) {
  const f = footerData(props);
  return (
    <footer className={cn("t4d-foot", f.rtl && "[direction:rtl]")}>
      <div className="t4d-foot-in">
        <ShopName as="p" place="foot" name={f.tagline || f.name} />
        <div className="t4d-foot-cols">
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
          {(f.phone || f.whatsappHref || f.address.length > 0) && (
            <div className="t4d-foot-contact">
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
          )}
        </div>
        <FooterExtras data={f} />
      </div>
      <HouseLine />
      <p className="t4d-rights">{f.rights}</p>
    </footer>
  );
}

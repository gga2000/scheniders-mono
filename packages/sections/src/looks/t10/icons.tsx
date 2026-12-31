// The look's own line icons, drawn at the weight of its letters. Server-safe.

import type { ReactNode } from "react";

type IconProps = { size?: number; className?: string };

function line(d: ReactNode, weight: number) {
  return function Icon({ size = 22, className }: IconProps) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
        {d}
      </svg>
    );
  };
}

export const BagIcon = line(
  <>
    <path d="M6 8h12l1.2 12H4.8L6 8z" />
    <path d="M9 8V7a3 3 0 0 1 6 0v1" />
  </>,
  2.2,
);
export const MenuIcon = line(<path d="M4 8h16M4 16h16" />, 2.4);
/** Points the way a line of Arabic runs on. */
export const GoIcon = line(<path d="M19 12H5M11 6l-6 6 6 6" />, 2.8);
export const TruckIcon = line(
  <>
    <path d="M2.5 6.5h11v9.5h-11zM13.5 9.5h4l3.5 3.5v3h-7.5" />
    <circle cx="7" cy="17.5" r="1.8" />
    <circle cx="17" cy="17.5" r="1.8" />
  </>,
  2,
);
export const ShieldIcon = line(
  <>
    <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z" />
    <path d="M8.8 12.2l2.2 2.2 4.2-4.4" />
  </>,
  2,
);
export const CashIcon = line(
  <>
    <rect x="2.5" y="6.5" width="19" height="11" rx="2.2" />
    <circle cx="12" cy="12" r="2.6" />
    <path d="M6 10v4M18 10v4" />
  </>,
  2,
);
export const GiftIcon = line(
  <>
    <rect x="3.5" y="9" width="17" height="11.5" rx="1.8" />
    <path d="M2.5 9h19M12 9v11.5M12 9c-1.6-4.6-6.2-4-5.2-1.4C7.4 9 12 9 12 9zm0 0c1.6-4.6 6.2-4 5.2-1.4C16.6 9 12 9 12 9z" />
  </>,
  2,
);
export const DownIcon = line(<path d="M6 9l6 6 6-6" />, 2.6);
export const CheckIcon = line(<path d="M5 12.5l4.4 4.5L19 7.5" />, 3.2);
export const PlayIcon = ({ className }: { className?: string }) => (
  <svg width="10" height="11" viewBox="0 0 10 11" aria-hidden="true" className={className}>
    <path d="M1 .8l8.4 4.7L1 10.2z" fill="currentColor" />
  </svg>
);
export const QuoteIcon = ({ className }: { className?: string }) => (
  <svg width="34" height="26" viewBox="0 0 34 26" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M0 26V15C0 6.5 4.6 1.4 13 0l1.3 4.2C10 5.4 8 8 7.8 12H14v14H0zm19.5 0V15C19.5 6.5 24.1 1.4 32.5 0l1.3 4.2c-4.3 1.2-6.3 3.8-6.5 7.8h6.2v14h-14z" />
  </svg>
);

const STAR = "M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5l-5.9 3.1 1.2-6.5L2.5 9.5l6.6-.9z";

/** Five stars, the first `count` of them full. */
export function Stars({ count }: { count: number }) {
  return (
    <span className="rh-stars" role="img" aria-label={`${count}/5`}>
      {[0, 1, 2, 3, 4].map((i) => (
        <svg key={i} viewBox="0 0 24 24" fill="currentColor" data-off={i < count ? undefined : ""} aria-hidden="true">
          <path d={STAR} />
        </svg>
      ))}
    </span>
  );
}

/** The road's icons by the name a shop's settings give them. */
export const ICONS = { truck: TruckIcon, shield: ShieldIcon, cash: CashIcon, gift: GiftIcon } as const;
export type IconName = keyof typeof ICONS;

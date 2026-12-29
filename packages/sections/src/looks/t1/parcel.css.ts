// The parcel of the thank-you page and the tracker (helpers/parcel) as a box
// of white card, shut with the look's own tape and standing in sun from the
// upper left.

const u = (n: number) => `calc(${n}*var(--u))`;

interface Card {
  /** The two ends of the card's own colour: in the sun, and what is printed on it. */
  light: string;
  dark: string;
  /** What shuts the box, as a ground and as one flat colour. */
  tape: string;
  flat: string;
  /** What the tape turns to in the shade. */
  deep: string;
}

export function cardParcel(parcel: string, { light, dark, tape, flat, deep }: Card): string {
  const card = (share: number) => `color-mix(in srgb,${light} ${share}%,${dark})`;
  const roll = (paper: string, side: string) =>
    `radial-gradient(circle,transparent 0 ${u(8.5)},${paper} ${u(9)} ${u(11.5)},color-mix(in srgb,${flat} 62%,${deep}) ${u(12)} ${u(13)},${side} ${u(13.5)})`;
  return `
${parcel} .p-front{background:linear-gradient(${card(96)},${card(90)})}
${parcel} .p-right{background:linear-gradient(${card(70)},${card(62)})}
${parcel} .p-in-back{background:linear-gradient(${card(60)},${card(48)})}
${parcel} .p-in-left{background:linear-gradient(${card(70)},${card(55)})}
${parcel} .p-in-bottom{background:${card(42)}}
${parcel} .p-flap{background:${light};box-shadow:inset 0 0 0 .5px ${card(70)}}
${parcel} .p-flap::after{background:${dark}}
${parcel} .p-marks{color:${dark};opacity:.4}
${parcel} .p-label{color:${dark};box-shadow:0 0 0 .5px ${card(76)},0 1px 1.5px ${card(50)}}
${parcel} .p-tape{background:${tape}}
${parcel} .p-tape-end path{fill:color-mix(in srgb,${flat} 78%,${deep})}
${parcel} .p-roll i{background:${roll(card(80), flat)}}
${parcel} .p-roll i:last-child{background:${roll(light, `color-mix(in srgb,${flat} 80%,#fff)`)}}
${parcel} .bk-parcel-shadow{left:${u(62)};top:${u(96)};width:${u(196)};height:${u(108)};margin:0;border-radius:0;background:color-mix(in srgb,var(--shade) 60%,transparent);clip-path:polygon(0 72%,58% 0,100% 34%,46% 100%)}
`;
}

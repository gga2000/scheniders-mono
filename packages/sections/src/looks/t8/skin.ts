// The quiet base of these five looks: the one the t6 looks share, with a
// taller closing photo on a phone. Each of these is a whole poster, its
// words on the calm wall over the subject.

import { skinOf as baseSkin } from "../t6/skin";

export const skinOf = (buttonRadius: string, weight: number) => `${baseSkin(buttonRadius, weight)}
@media (max-width:1023px){[data-store-root] [data-photo-ask]{aspect-ratio:9/16;max-height:52rem}}
[data-store-root] [data-photo-ask] h2{font-size:clamp(2.5rem,11vw,3.6rem);line-height:1.2}
[data-store-root] [data-photo-ask] p{font-size:1.125rem;font-weight:600}
@media (min-width:1024px){[data-store-root] [data-photo-ask]{height:min(88svh,52rem)}
[data-store-root] [data-photo-ask] h2{font-size:clamp(4rem,5.4vw,5.6rem)}
[data-store-root] [data-photo-ask] p{font-size:1.5rem}}
`;

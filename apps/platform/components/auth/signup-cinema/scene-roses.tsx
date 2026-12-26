import { Art } from "./art";
import { useBeats } from "./use-beats";
import { Words } from "./words";

const BOUQUETS = [
    { id: "birthday", words: "roses-birthday", label: 65.2 },
    { id: "love", words: "roses-love", label: 85.2 },
    { id: "grad", words: "roses-grad", label: 37.9 },
] as const;
/** When the second and the third are picked on the ribbon. */
const PICKS = [1680, 3880] as const;

/** A flower shop: a bouquet for each occasion, picked on the ribbon (look t4_warda). */
export function SceneRoses({ live }: { live: boolean }) {
    const at = useBeats(live, PICKS);
    return (
        <div className="sc-roses absolute inset-0" data-at={at}>
            <div className="sc-stage absolute inset-x-0 top-0 overflow-hidden">
                <div key={at} className="sc-roses-word absolute inset-0">
                    <Words file={BOUQUETS[at].words} x="50%" y={179} />
                </div>
                {BOUQUETS.map(({ id }, i) => (
                    <div key={id} className="sc-bouquet absolute" data-is={i === at ? "up" : "down"}>
                        <Art file={`bouquet-${id}.webp`} className="inset-0 h-full w-full object-contain object-bottom" />
                    </div>
                ))}
            </div>
            <div className="sc-ribbon absolute inset-x-0 bottom-0 flex flex-row-reverse justify-center">
                {BOUQUETS.map(({ id, label }, i) => (
                    <span key={id} className="sc-ribbon-label relative" data-on={i === at || undefined} style={{ width: `calc(var(--u) * ${label})` }}>
                        <Art file={`ribbon-${id}.svg`} className="left-0 w-full" />
                    </span>
                ))}
            </div>
        </div>
    );
}

import { Art } from "./art";
import { Words } from "./words";

/** A jeweller's: the magnifier goes over the tray and rests on the ring (look t1_lapis). */
export function SceneGold() {
    return (
        <div className="sc-gold absolute inset-0">
            <Words file="gold" x="100% - var(--u) * 20" y={43.5} />
            <div className="sc-gold-tray absolute">
                <Art file="gold-tray.webp" className="inset-0 h-full w-full" />
                <div className="sc-loupe absolute left-0 top-0 rounded-full">
                    <div className="absolute inset-0 overflow-hidden rounded-full">
                        <Art file="gold-tray.webp" className="sc-loupe-view left-0 top-0" />
                    </div>
                    <span className="sc-loupe-rim absolute inset-0 rounded-full" />
                </div>
            </div>
        </div>
    );
}

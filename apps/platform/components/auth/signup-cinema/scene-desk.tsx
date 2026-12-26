import { Art } from "./art";
import { ReadyLine } from "./ready-line";
import { Words } from "./words";

/** A gaming shop: the lights flick on over the desk (look t2_nightdesk). */
export function SceneDesk() {
    return (
        <div className="sc-desk absolute inset-0">
            <Art file="desk-photo.webp" className="sc-lights inset-0 h-full w-full object-cover object-bottom" />
            <div className="sc-desk-shade absolute inset-0" />
            <div className="sc-desk-words absolute inset-0">
                <Words file="desk" x="100% - var(--u) * 348" y={213} />
            </div>
            <ReadyLine />
        </div>
    );
}

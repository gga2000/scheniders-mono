import { Art } from "./art";
import { Words } from "./words";

/** A sweets shop: the tray turns (look t4_siniya). */
export function SceneTray() {
    return (
        <div className="sc-tray absolute inset-0">
            <div className="sc-plate absolute">
                <Art file="tray-photo.webp" className="sc-spin inset-0 h-full w-full" />
            </div>
            <Words file="tray" x="50%" y={161.8} />
            <Words file="tray-line" x="50%" y={384} />
        </div>
    );
}

import { Art } from "./art";
import { Words } from "./words";
import "./scene-car.css";

/** A car parts shop: which car is it for? (look t2_livery) */
export function SceneCar() {
    return (
        <div className="sc-car absolute inset-0">
            <Art file="car-photo.webp" className="sc-car-photo left-0 h-full w-full object-cover" />
            <div className="sc-car-words absolute inset-0">
                <Words file="car" x="100% - var(--u) * 14" y={142} />
            </div>
        </div>
    );
}

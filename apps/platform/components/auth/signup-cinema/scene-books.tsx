import { Art } from "./art";
import { ReadyLine } from "./ready-line";
import { Words } from "./words";

/** A stationery shop: the moon comes up over a paper city (look t4_daftar). */
export function SceneBooks() {
    return (
        <div className="sc-books absolute inset-0">
            <Art file="moon.webp" className="sc-moon" />
            <Art file="city.webp" className="sc-city object-cover object-top" />
            <div className="sc-books-foot absolute inset-x-0 bottom-0" />
            <Words file="books" x="50%" y={175.6} />
            <Words file="books-line" x="50%" y={243} />
            <ReadyLine />
        </div>
    );
}

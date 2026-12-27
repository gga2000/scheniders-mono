import { Art } from "./art";
import { Words } from "./words";
import "./scene-tools.css";

const TOOLS = ["hammer", "pliers", "screwdrivers", "drill"] as const;

/** A tool shop: every tool goes up on its own hook (look t2_workshop). */
export function SceneTools() {
    return (
        <div className="sc-tools absolute inset-0">
            <Words file="tools" x="100% - var(--u) * 48" y={172} />
            {TOOLS.map((tool) => (
                <div key={tool} className={`sc-tools-${tool} sc-tools-hung absolute`}>
                    <span className="sc-tools-hook absolute" />
                    <Art file={`tools-${tool}.webp`} className="static w-full" />
                </div>
            ))}
        </div>
    );
}

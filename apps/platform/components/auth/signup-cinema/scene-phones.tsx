import { Art } from "./art";
import { Words } from "./words";
import "./scene-phones.css";

const DEVICES = ["phones-new", "phones-head", "phones-watch"] as const;

/** A phone shop: three devices, each with its own numbers under it (look t2_volt). */
export function ScenePhones() {
    return (
        <div className="sc-phones absolute inset-0">
            <div className="sc-phones-track absolute inset-0">
                {DEVICES.map((file, i) => (
                    <div key={file} className="absolute inset-0" style={{ translate: `${i * -100}cqw 0` }}>
                        <div className="sc-phones-stage absolute overflow-hidden">
                            <Art file={`${file}.webp`} className={`${file} inset-0 h-full w-full`} />
                        </div>
                        <Words file={file} x="100% - var(--u) * 48" y={118} />
                        <Art file={`${file}-facts.svg`} className="sc-phones-facts" />
                    </div>
                ))}
            </div>
            <div className="sc-phones-dots absolute">
                {DEVICES.map((file) => (
                    <span key={file} />
                ))}
                <span className="sc-phones-here" />
            </div>
        </div>
    );
}

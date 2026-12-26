import { motion } from "framer-motion";
import { useReducedMotion } from "@/components/first-run/film";
import type { SignupTemplate } from "@/lib/signup-draft";
import { TemplatePhone } from "./template-phone";

const EASE = [0.16, 1, 0.3, 1] as const;
/** Behind first, so the one in front lands last and on top. */
const PLACES = [
    { at: 1, x: -29, y: 7, z: -30, turn: 30, tilt: -3, delay: 0.9 },
    { at: 2, x: 29, y: 7, z: -30, turn: -30, tilt: 3, delay: 1.1 },
    { at: 0, x: 0, y: 0, z: 0, turn: 0, tilt: 0, delay: 1.4 },
];

/** Three templates drawn for what they sell rise into the light of the shop; the one in front walks down its page. */
export function TemplateFan({ templates }: { templates: readonly SignupTemplate[] }) {
    const still = useReducedMotion();
    return (
        <div className="absolute inset-x-0 bottom-0 flex h-[72cqw] justify-center [perspective:150cqw]">
            {PLACES.map(({ at, x, y, z, turn, tilt, delay }) => {
                const template = templates[at];
                if (!template) return null;
                const place = { x: `${x}cqw`, y: `${y}cqw`, z: `${z}cqw`, rotateY: turn, rotateZ: tilt, opacity: 1 };
                return (
                    <motion.div
                        key={template.id}
                        className="absolute top-0"
                        initial={still ? false : { ...place, x: `${x * 0.4}cqw`, y: "85cqw", rotateY: turn * 2.2, rotateZ: tilt * 4 }}
                        animate={place}
                        transition={{ duration: 1.7, ease: EASE, delay }}
                    >
                        <TemplatePhone template={template} width={38} walk={at === 0} />
                    </motion.div>
                );
            })}
        </div>
    );
}

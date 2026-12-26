import { motion } from "framer-motion";
import { useReducedMotion } from "@/components/first-run/film";
import type { SignupTemplate } from "@/lib/signup-draft";
import { TemplatePhone } from "./template-phone";

const EASE = [0.16, 1, 0.3, 1] as const;
const WIDTH = 42;
/** How far down the street each pair of shops stands. */
const DEPTHS = [-18, -78, -160];

/**
 * The templates as shop fronts on both sides of the lit street, running away
 * to the same point as the street in the film (day-done), each with its light
 * on the wet ground.
 */
export function TemplateStreet({ templates }: { templates: readonly SignupTemplate[] }) {
    const still = useReducedMotion();
    return (
        <div className="absolute inset-0 [perspective-origin:50%_64%] [perspective:90cqw]">
            <motion.div
                className="absolute inset-0 [transform-style:preserve-3d]"
                initial={still ? false : { z: "-26cqw" }}
                animate={{ z: "0cqw" }}
                transition={{ duration: 9, ease: [0.2, 0.6, 0.2, 1] }}
            >
                {templates.map((template, i) => {
                    const left = i % 2 === 0;
                    const depth = DEPTHS[Math.floor(i / 2)] ?? 0;
                    const place = { x: `${left ? -50 : 50}cqw`, z: `${depth}cqw`, rotateY: left ? 68 : -68, opacity: 1 };
                    return (
                        <motion.div
                            key={template.id}
                            className="absolute bottom-[6cqw] left-1/2"
                            style={{ marginLeft: `${-WIDTH / 2}cqw` }}
                            initial={still ? false : { ...place, x: `${left ? -95 : 95}cqw`, opacity: 0 }}
                            animate={place}
                            transition={{ duration: 1.5, ease: EASE, delay: 0.3 + (templates.length - i) * 0.14 }}
                        >
                            <TemplatePhone template={template} width={WIDTH} />
                            <TemplatePhone
                                template={template}
                                width={WIDTH}
                                className="absolute inset-x-0 top-full opacity-40 blur-[3px] [mask-image:linear-gradient(0deg,#000,transparent_38%)]"
                                style={{ scale: "1 -1" }}
                            />
                        </motion.div>
                    );
                })}
            </motion.div>
        </div>
    );
}

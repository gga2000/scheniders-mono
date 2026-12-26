import { motion } from "framer-motion";
import { useReducedMotion } from "@/components/first-run/film";
import type { SignupTemplate } from "@/lib/signup-draft";
import { TemplatePhone } from "./template-phone";

const COLUMNS = 4;

/** Templates of every kind on a wall seen from the side, its columns sliding past each other and coming to rest. */
export function TemplateWall({ templates }: { templates: readonly SignupTemplate[] }) {
    const still = useReducedMotion();
    return (
        <div className="absolute inset-0 overflow-hidden [mask-image:linear-gradient(180deg,#000_34%,transparent_56%)] [perspective:130cqw]">
            <motion.div
                className="absolute -top-[34cqw] left-1/2 flex gap-[3.5cqw]"
                initial={still ? false : { x: "-50%", rotateX: 34, rotateY: -10, rotateZ: 18, z: "-60cqw", opacity: 0 }}
                animate={{ x: "-50%", rotateX: 26, rotateY: -8, rotateZ: 13, z: "0cqw", opacity: 1 }}
                transition={{ duration: 2.4, ease: [0.16, 1, 0.3, 1] }}
            >
                {Array.from({ length: COLUMNS }, (_, column) => (
                    <motion.div
                        key={column}
                        className="flex flex-col gap-[3.5cqw]"
                        initial={still ? false : { y: column % 2 === 0 ? "-62cqw" : "0cqw" }}
                        animate={{ y: column % 2 === 0 ? "-12cqw" : "-50cqw" }}
                        transition={{ duration: 26, ease: [0.15, 0.55, 0.3, 1] }}
                    >
                        {templates.filter((_, i) => i % COLUMNS === column).map((template) => (
                            <TemplatePhone key={template.id} template={template} width={27} />
                        ))}
                    </motion.div>
                ))}
            </motion.div>
        </div>
    );
}

import type { CSSProperties } from "react";
import { fitName } from "../shell/name-fit";

/** A category's name in the sky of its world, as large as the sky allows. */
export function WorldName({ as: Heading, name }: { as: "h1" | "h2"; name: string }) {
  const { lines, ems } = fitName(name);
  return (
    <Heading data-lines={lines} style={{ "--ems": ems } as CSSProperties}>
      {name}
    </Heading>
  );
}

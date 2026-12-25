/** The drawing of a stage's shop, its sign still empty, inside an svg: it stands on y 280 with its middle at x 130. */
export function StageDrawing({ stage }: { stage: number }) {
    return <image href={`/icons/stages/${stage}.svg`} x={-50} y={-34} width={360} height={314} />;
}

/** How much fur and feather this machine is asked to draw. Set once, from the graphics level, before the first animal is built. */
let detail = 1;
/** `d` is the detail of the graphics level: 1 high, 0.7 medium, 0.62 mobile, 0.4 and under for weak or software renderers. */
export const setFurDetail = (d: number) => { detail = Number.isFinite(d) ? Math.min(1, Math.max(0.2, d)) : 1; };
/** Share of the full groom to grow: all of it, about three fifths, or a light coat. */
export const furDetail = () => (detail >= 0.95 ? 1 : detail >= 0.55 ? 0.62 : 0.24);
/** Light graphics: fewer, wider cards and plainer skin. */
export const lightFur = () => detail < 0.55;

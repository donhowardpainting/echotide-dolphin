const ask = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
/** How much of a shake or a stopped moment to keep: all of it, or a trace for anybody who has asked for less motion. */
export const motion = () => (ask?.matches ? 0.12 : 1);

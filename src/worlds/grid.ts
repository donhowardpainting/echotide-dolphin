/** The height-field grid, shared by physics, the seabed mesh and the water shader. */
const N = 384, SIZE = 480;
export const GRID = { N, SIZE, CELL: SIZE / (N - 1), X: -230, Z: -280 } as const;

const f = (n: number) => n.toFixed(6);
/** `groundAt(xz)`: height of seabed or land in metres, deep outside the grid. */
export const GROUND_GLSL = `uniform highp sampler2D uHeight;
float groundAt(vec2 p){ vec2 u = (p - vec2(${f(GRID.X)}, ${f(GRID.Z)})) / ${f(GRID.CELL)} + .5; if (u.x < 1. || u.y < 1. || u.x > ${f(N - 1)} || u.y > ${f(N - 1)}) return -12.; return texture(uHeight, u / ${f(N)}).r; }
`;
/** Waves flatten as they run up the shallows. Must match `shoal` in Waves.ts. */
export const SHOAL_GLSL = 'float shoal(float depth){ return mix(.22, 1., smoothstep(.2, 5., depth)); }\n';

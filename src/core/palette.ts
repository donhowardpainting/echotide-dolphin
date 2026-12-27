import { Color } from 'three';

/** The whole game is mixed from these. */
export const PAL = {
  SURF: '#1FB6C1', PELAGIC: '#0B4B64', ABYSS: '#071E2E', CORAL: '#E86F52', SAND: '#F2DFB6',
  FOAM: '#F7FBF9', BIO: '#6CF6FF', SOLAR: '#FFB84D', EMBER: '#FF6B35',
} as const;

/** GLSL constants in linear light. */
const constants = (skip: readonly string[] = []) => Object.entries(PAL).filter(([k]) => !skip.includes(k)).map(([k, hex]) => {
  const c = new Color(hex);
  return `const vec3 ${k} = vec3(${c.r.toFixed(5)}, ${c.g.toFixed(5)}, ${c.b.toFixed(5)});`;
}).join('\n') + '\n';
export const GLSL_PALETTE = constants();
/** In the living world the three water colours belong to the country, so they are uniforms there. */
export const GLSL_SEA_PALETTE = `${constants(['SURF', 'PELAGIC', 'ABYSS'])}uniform vec3 uWater[3];
#define SURF uWater[0]
#define PELAGIC uWater[1]
#define ABYSS uWater[2]
`;

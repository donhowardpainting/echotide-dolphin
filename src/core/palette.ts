import { Color } from 'three';

/** The whole game is mixed from these. */
export const PAL = {
  SURF: '#1FB6C1', PELAGIC: '#0B4B64', ABYSS: '#071E2E', CORAL: '#E86F52', SAND: '#F2DFB6',
  FOAM: '#F7FBF9', BIO: '#6CF6FF', SOLAR: '#FFB84D', EMBER: '#FF6B35',
} as const;

/** GLSL constants in linear light. */
export const GLSL_PALETTE = Object.entries(PAL).map(([k, hex]) => {
  const c = new Color(hex);
  return `const vec3 ${k} = vec3(${c.r.toFixed(5)}, ${c.g.toFixed(5)}, ${c.b.toFixed(5)});`;
}).join('\n') + '\n';

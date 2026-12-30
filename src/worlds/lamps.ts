import { Vector3, Vector4 } from 'three';

/** Lights that belong to a place and not to the sun: 0 is the player's own headlamp, 1 and 2 are fire in the seabed. All dark on the home reef. */
export const LAMPS = {
  /** xyz, and how far it carries. */ uLampP: { value: [new Vector4(0, 0, 0, 1), new Vector4(0, 0, 0, 1), new Vector4(0, 0, 0, 1)] },
  /** Linear colour, and strength. */ uLampC: { value: [new Vector4(), new Vector4(), new Vector4()] },
  /** Which way the headlamp points. */ uLampD: { value: new Vector3(0, 0, -1) },
  /** What the seabed is dyed, and how strongly. */ uGround: { value: new Vector4(1, 1, 1, 0) },
};
export const LAMP_GLSL = `uniform vec4 uLampP[3], uLampC[3], uGround; uniform vec3 uLampD;
vec3 lamps(vec3 wp, vec3 N, vec3 alb){ vec3 o = vec3(0.); for (int i = 0; i < 3; i++) { if (uLampC[i].a <= 0.) continue; vec3 L = uLampP[i].xyz - wp; float d = length(L), r = uLampP[i].w; if (d > r) continue; L /= max(d, .01);
  float k = uLampC[i].a * smoothstep(r, r * .15, d) / (1. + 5. * d * d / (r * r)); if (i == 0) k *= .14 + .86 * smoothstep(.52, .95, dot(-L, uLampD)); o += alb * uLampC[i].rgb * k * (.22 + .78 * max(dot(N, L), 0.)); } return o; }
`;
/** For the seabed: dye it, then light it. */
export const GROUND_FRAG = 'if (uGround.a > 0.) alb = mix(alb, uGround.rgb * (.30 + 1.9 * dot(alb, vec3(.34, .50, .16))), uGround.a); emis += lamps(vW, N, alb);';

// The guns' camouflage (shared/defs/mods.js SKINS): each a pattern worked out in the gun's own space, so it runs unbroken
// round every part and needs no unwrapping or picture of its own. It goes over the paint of the material it is given (the
// hands' weapon material or the world's): the parts' light and dark, their wear and their shine come through it.
import * as THREE from 'three';
import { SKINS } from '../../../shared/defs.js';

export const camoTime = { value: 0 }; // (the two that move: set each frame by the view model)

const NOISE = `
varying vec3 vCamo;
uniform float uCamoT;
vec3 camoGlow = vec3( 0.0 );
vec3 camoShine = vec3( 0.0 );
float cHash( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1130, 0.0973 ) ); p += dot( p, p.yzx + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }
vec3 cHash3( vec3 p ) { return vec3( cHash( p ), cHash( p + 17.3 ), cHash( p + 41.7 ) ); }
float cNoise( vec3 p ) {
  vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( cHash( i ), cHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( cHash( i + vec3( 0, 1, 0 ) ), cHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
    mix( mix( cHash( i + vec3( 0, 0, 1 ) ), cHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( cHash( i + vec3( 0, 1, 1 ) ), cHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}
float cFbm( vec3 p ) { return 0.55 * cNoise( p ) + 0.3 * cNoise( p * 2.1 + 7.0 ) + 0.15 * cNoise( p * 4.3 + 19.0 ); }
// the nearest cell's own number, and how far off its edge is
vec2 cCell( vec3 p ) {
  vec3 i = floor( p ), f = fract( p ); float a = 9.0, b = 9.0, id = 0.0;
  for ( int x = -1; x <= 1; x ++ ) for ( int y = -1; y <= 1; y ++ ) for ( int z = -1; z <= 1; z ++ ) {
    vec3 g = vec3( float( x ), float( y ), float( z ) ), h = cHash3( i + g ); vec3 r = g + h - f; float d = dot( r, r );
    if ( d < a ) { b = a; a = d; id = h.x; } else if ( d < b ) b = d;
  }
  return vec2( id, sqrt( b ) - sqrt( a ) );
}
`;
// c: the colour; s: how much it shines; glow: light of its own. p: the gun's space, in metres; t: s
const PATTERN = {
  woodland: `float n = cFbm( p * vec3( 34.0, 34.0, 20.0 ) ), m = cFbm( p * vec3( 40.0, 40.0, 24.0 ) + 31.0 );
    c = vec3( 0.30, 0.31, 0.15 ); if ( n > 0.52 ) c = vec3( 0.12, 0.20, 0.08 ); if ( m > 0.56 ) c = vec3( 0.29, 0.18, 0.09 ); if ( abs( n - m ) < 0.028 ) c = vec3( 0.035 );`,
  digital: `vec3 q = floor( p * 210.0 ) / 210.0; float n = cFbm( q * vec3( 32.0, 32.0, 18.0 ) ) + 0.12 * ( cHash( q * 977.0 ) - 0.5 );
    c = vec3( 0.80, 0.86, 0.90 ); if ( n > 0.46 ) c = vec3( 0.52, 0.62, 0.70 ); if ( n > 0.55 ) c = vec3( 0.24, 0.34, 0.44 ); if ( n > 0.64 ) c = vec3( 0.07, 0.11, 0.16 );`,
  tiger: `float w = cFbm( p * 22.0 ); float k = sin( p.z * 150.0 + p.y * 70.0 + w * 13.0 ); float e = 0.25 + 0.75 * cNoise( p * 38.0 );
    c = mix( vec3( 0.34, 0.02, 0.02 ), vec3( 0.72, 0.06, 0.04 ), cNoise( p * 30.0 + 5.0 ) ); c = mix( c, vec3( 0.025, 0.018, 0.02 ), smoothstep( e - 0.12, e + 0.06, k ) ); s = 0.8;`,
  gold: `float n = cFbm( p * 20.0 ); float cut = smoothstep( 0.05, 0.16, abs( sin( n * 22.0 ) ) );
    c = mix( vec3( 0.36, 0.13, 0.0 ), mix( vec3( 0.80, 0.40, 0.02 ), vec3( 0.98, 0.58, 0.08 ), cNoise( p * vec3( 12.0, 60.0, 12.0 ) ) ), cut ); s = 1.6; gloss = 1.0;`,
  splinter: `vec3 q = p * vec3( 40.0, 40.0, 24.0 ); q.y += q.z * 0.6; vec2 v = cCell( q ); float h = v.x;
    c = h < 0.3 ? vec3( 0.045, 0.06, 0.04 ) : h < 0.55 ? vec3( 0.11, 0.17, 0.07 ) : h < 0.8 ? vec3( 0.30, 0.55, 0.08 ) : vec3( 0.60, 0.95, 0.14 );
    c *= 0.75 + 0.25 * smoothstep( 0.0, 0.09, v.y ); if ( h >= 0.8 ) glow = c * 0.22;`,
  damascus: `float n = cFbm( p * vec3( 30.0, 30.0, 14.0 ) ); float l = 0.5 + 0.5 * sin( n * 95.0 + p.z * 60.0 );
    c = mix( vec3( 0.10, 0.12, 0.15 ), vec3( 0.66, 0.72, 0.80 ), smoothstep( 0.30, 0.72, l ) ); c = mix( c, c * vec3( 0.75, 0.95, 1.35 ), cNoise( p * 16.0 ) ); s = 1.5; gloss = 0.45;`,
  molten: `vec3 q = p * vec3( 44.0, 44.0, 30.0 ) + cNoise( p * 60.0 ) * 0.5; vec2 v = cCell( q ); float flow = 0.55 + 0.45 * sin( t * 1.6 + cFbm( p * 18.0 + vec3( 0.0, 0.0, t * 0.25 ) ) * 14.0 );
    float crack = 1.0 - smoothstep( 0.02, 0.17, v.y ); c = vec3( 0.05, 0.04, 0.04 ) * ( 0.7 + v.x ); glow = mix( vec3( 0.9, 0.10, 0.01 ), vec3( 1.0, 0.62, 0.12 ), crack * flow ) * crack * ( 0.35 + 0.75 * flow );`,
  abyss: `vec3 q = p * 20.0; float n = cFbm( q + vec3( 0.0, t * 0.10, t * 0.16 ) ); float m = cFbm( q * 1.7 + n * 2.6 - vec3( t * 0.08, 0.0, t * 0.12 ) );
    float vein = 1.0 - smoothstep( 0.0, 0.055, abs( m - 0.5 ) ); c = mix( vec3( 0.012, 0.008, 0.03 ), vec3( 0.10, 0.02, 0.22 ), n );
    glow = mix( vec3( 0.32, 0.05, 0.85 ), vec3( 0.10, 0.55, 0.95 ), smoothstep( 0.35, 0.65, n ) ) * vein * 0.85; vec3 g = floor( p * 260.0 ); float st = step( 0.992, cHash( g ) ); glow += vec3( 0.8, 0.85, 1.0 ) * st * ( 0.5 + 0.5 * sin( t * 3.0 + cHash( g + 3.0 ) * 40.0 ) ); s = 1.4;`,
  bone: `vec2 v = cCell( p * vec3( 46.0, 46.0, 26.0 ) + cNoise( p * 50.0 ) * 0.6 ); float n = cFbm( p * 26.0 );
    c = mix( vec3( 0.52, 0.44, 0.30 ), vec3( 0.86, 0.80, 0.66 ), smoothstep( 0.3, 0.65, n ) ); c *= mix( 0.22, 1.0, smoothstep( 0.0, 0.07, v.y ) );
    float b = cFbm( p * vec3( 24.0, 24.0, 12.0 ) + 11.0 ); c = mix( c, vec3( 0.34, 0.015, 0.012 ), smoothstep( 0.57, 0.60, b ) ); s = 0.5;`,
  carbon: `vec3 q = p * 170.0; float a = step( 0.5, fract( ( q.z + q.y + q.x ) * 0.25 ) ), b = 0.5 + 0.5 * sin( ( a > 0.5 ? q.z : q.y + q.x ) * 6.283 );
    c = mix( vec3( 0.018, 0.019, 0.022 ), vec3( 0.13, 0.14, 0.155 ), b * ( 0.45 + 0.55 * a ) ); s = 1.6; gloss = 0.55;`,
  medic: `float z = p.z * 13.0 + abs( p.y ) * 11.0; float k = fract( z ); float n = cFbm( p * 30.0 );
    c = vec3( 0.80, 0.81, 0.80 ) * ( 0.86 + 0.2 * n ); if ( k > 0.62 && k < 0.86 ) c = vec3( 0.68, 0.03, 0.035 ); if ( k > 0.92 ) c = vec3( 0.16, 0.17, 0.18 ); s = 0.9;`,
  hazard: `float k = fract( ( p.z + p.y ) * 15.0 ); float w = smoothstep( 0.62, 0.66, cFbm( p * vec3( 60.0, 60.0, 36.0 ) ) );
    c = k < 0.5 ? vec3( 0.86, 0.50, 0.015 ) : vec3( 0.022, 0.022, 0.024 ); c = mix( c, vec3( 0.24, 0.23, 0.21 ), w ); s = 0.7;`,
  circuit: `vec3 q = p * 95.0; vec3 i = floor( q ), f = fract( q ); float h = cHash( i ); float u = h < 0.5 ? f.z : f.y; float tr = 1.0 - smoothstep( 0.06, 0.12, abs( u - 0.5 ) );
    float pad = h > 0.86 ? 1.0 - smoothstep( 0.24, 0.30, length( f.yz - 0.5 ) ) : 0.0; float run = 0.35 + 0.65 * smoothstep( 0.6, 1.0, sin( ( p.z * 26.0 + h * 2.0 ) - t * 3.0 ) );
    c = vec3( 0.010, 0.035, 0.038 ) + 0.02 * h; glow = vec3( 0.04, 0.82, 0.70 ) * ( tr * step( 0.3, h ) * 0.55 + pad ) * run * 0.9; s = 1.1;`,
  contour: `float n = cFbm( p * vec3( 17.0, 17.0, 11.0 ) ) * 15.0; float k = abs( fract( n ) - 0.5 ) * 2.0; float major = step( 0.5, fract( floor( n ) * 0.25 + 0.3 ) );
    c = mix( vec3( 0.022, 0.075, 0.085 ), vec3( 0.07, 0.21, 0.21 ), clamp( n / 15.0 * 1.5 - 0.3, 0.0, 1.0 ) ); c = mix( c, mix( vec3( 0.42, 0.68, 0.62 ), vec3( 0.95, 0.62, 0.20 ), major ), smoothstep( 0.78, 0.93, k ) ); s = 0.9;`,
  plasma: `vec3 q = p * 26.0; float n = cFbm( q + vec3( t * 0.35, 0.0, -t * 0.5 ) ), m = cFbm( q * 1.6 + n * 3.0 + vec3( 0.0, t * 0.3, t * 0.2 ) );
    float arc = 1.0 - smoothstep( 0.0, 0.045, abs( m - 0.5 ) ), haze = 1.0 - smoothstep( 0.0, 0.17, abs( m - 0.5 ) );
    c = vec3( 0.03, 0.008, 0.045 ); glow = mix( vec3( 0.95, 0.06, 0.45 ), vec3( 0.35, 0.10, 0.95 ), smoothstep( 0.35, 0.65, n ) ) * haze * 0.3 + vec3( 1.0, 0.62, 0.85 ) * arc * ( 0.6 + 0.4 * sin( t * 5.0 + p.z * 45.0 ) ); s = 1.3;`,
  obsidian: `vec3 q = p * vec3( 30.0, 30.0, 17.0 ) + cNoise( p * 42.0 ) * 0.7; vec2 v = cCell( q ); float vein = 1.0 - smoothstep( 0.012, 0.065, v.y );
    float run = pow( 0.5 + 0.5 * sin( p.z * 22.0 - t * 1.5 + v.x * 3.0 ), 8.0 ); c = mix( vec3( 0.012, 0.011, 0.017 ) + 0.018 * v.x, vec3( 0.86, 0.50, 0.08 ), vein ); glow = vec3( 1.0, 0.68, 0.20 ) * vein * run * 0.75; s = 1.9; gloss = 0.35 + 0.65 * vein;`,
  diamond: `vec2 v = cCell( p * vec3( 58.0, 58.0, 40.0 ) ); float tw = pow( 0.5 + 0.5 * sin( v.x * 40.0 + t * 1.3 + p.z * 60.0 ), 6.0 );
    c = mix( vec3( 0.34, 0.55, 0.72 ), vec3( 0.88, 0.97, 1.0 ), v.x ); c = mix( vec3( 0.95, 1.0, 1.0 ), c, smoothstep( 0.0, 0.05, v.y ) ); glow = vec3( 0.55, 0.8, 1.0 ) * tw * 0.35; s = 1.8; gloss = 0.7;`,
};

// A pattern is a program of its own, and a field full of guns is a dozen of them: on one the driver has not seen yet a gun of somebody else's goes on
// in its plain finish till its program is built behind the picture (camoStep), so that no frame waits for it. soon.on: while such a gun is dressed
export const soon = { on: false };
const waiting = new Map(), built = new Set(); // material -> the meshes that are to have it; those that are there
let now = null;
export function wear(mesh, m, base) {
  mesh.userData.paint = m;
  if (!soon.on || m === base || built.has(m)) return void (mesh.material = m);
  mesh.material = base;
  if (!waiting.has(m)) waiting.set(m, new Set());
  waiting.get(m).add(mesh);
}
/** Once a frame: one of them asked for, or seen to be there */
export function camoStep(renderer, target, scene, camera) {
  if (now) {
    const program = renderer.properties.get(now).currentProgram;
    if (program && !program.isReady()) return;
    built.add(now);
    for (const mesh of waiting.get(now) || []) if (mesh.userData.paint === now) mesh.material = now;
    waiting.delete(now);
    now = null;
  } else if (waiting.size) {
    const [m, meshes] = waiting.entries().next().value, probe = [...meshes][0].clone(false), was = renderer.getRenderTarget();
    probe.material = now = m;
    renderer.setRenderTarget(target);
    renderer.compile(probe, camera, scene);
    renderer.setRenderTarget(was);
  }
}

const made = new Map();
/** `base` with a paint's camouflage on it; the same material each time it is asked for */
export function camoMaterial(base, skin) {
  const kind = SKINS[skin]?.camo;
  if (!PATTERN[kind]) return base;
  const key = `${base.uuid}|${kind}`;
  let m = made.get(key);
  if (m) return m;
  m = base.clone();
  const own = base.customProgramCacheKey();
  m.customProgramCacheKey = () => `${own}|camo-${kind}`;
  m.onBeforeCompile = (shader, r) => {
    base.onBeforeCompile(shader, r);
    shader.uniforms.uCamoT = camoTime;
    const swap = (src, a, b) => {
      if (!src.includes(a)) throw new Error(`camoMaterial: no ${a}`);
      return src.replace(a, b);
    };
    shader.vertexShader = swap(swap(shader.vertexShader, '#include <common>', '#include <common>\nvarying vec3 vCamo;'), '#include <begin_vertex>', '#include <begin_vertex>\nvCamo = position;');
    let f = swap(shader.fragmentShader, '#include <common>', `#include <common>\n${NOISE}`);
    f = swap(
      f,
      '#include <normal_fragment_begin>',
      `{
        vec3 p = vCamo, c = vec3( 0.5 ), glow = vec3( 0.0 ); float s = 0.6, t = uCamoT, gloss = 0.0;
        ${PATTERN[kind]}
        // (what was darkest on the gun - its bores, slots and seams - stays dark: the shape is still there to see)
        float lum = dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) );
        float keep = mix( 0.45, 1.12, smoothstep( 0.004, 0.16, lum ) );
        diffuseColor.rgb = c * keep; specularStrength = max( specularStrength * 0.5, 0.35 ) * s; camoGlow = glow * keep; camoShine = c * gloss * keep;
      }
      #include <normal_fragment_begin>`
    );
    // polished metal: bands of light and dark given back as the gun turns, as strong as the light on it
    f = swap(
      f,
      '#include <opaque_fragment>',
      `if ( camoShine.r > 0.0 ) {
        vec3 cR = reflect( -normalize( vViewPosition ), normalize( normal ) );
        float cB = 0.55 * smoothstep( 0.05, 0.75, cR.y ) + 0.9 * pow( clamp( 1.0 - abs( cR.y - 0.42 - 0.25 * cR.x ) * 4.5, 0.0, 1.0 ), 2.0 ) + 0.4 * pow( 1.0 - clamp( dot( normalize( normal ), normalize( vViewPosition ) ), 0.0, 1.0 ), 3.0 );
        float cL = dot( outgoingLight, vec3( 0.4 ) ) + 0.06;
        outgoingLight = outgoingLight * vec3( 1.0, 0.93, 0.85 ) + ( camoShine + camoShine * camoShine * 0.6 ) * cB * cL * 2.6;
      }
      #include <opaque_fragment>`
    );
    shader.fragmentShader = swap(f, '#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += camoGlow;');
  };
  made.set(key, m);
  return m;
}

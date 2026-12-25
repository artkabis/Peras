import type { Pictures } from "./pictures.ts";
import type { Program, programs, View } from "./scene.ts";
import { signs } from "./signs.ts";
import type { Mat3, Vec3 } from "./space.ts";

// The collider, drawn as a photograph would show it. Its faces are written by
// tunnel.peras and hall.peras, what they are made of by grain.peras. Their
// light, shadows and all, was followed ray by ray by rays.peras and kept in
// pictures (scripts/infinities-light.mjs): the page reads it, and adds what
// moves with the eye, what shines.

/** A solid as the worker gives it: 32 bytes a corner, its faces in four
 * layers and one more, and where the light of a few of its sheets is, for
 * what shines. */
export interface Built {
  name: "tunnel" | "hall";
  points: Uint8Array<ArrayBuffer>;
  faces: Uint32Array<ArrayBuffer>;
  layers: number[];
  side: number;
  rows: number;
  /** Five numbers a sheet: its first texel, how many across and along,
   * whether it lies on its side. */
  marks: number[];
}
export interface MachineView {
  /** From the machine's metres to before the eye: way, place, size. */
  turn: Mat3;
  shift: Vec3;
  scale: number;
  /** Where the eye is, in the machine's metres. */
  eye: Vec3;
  seen: number;
  /** How much the last collision still shines. */
  flash: number;
  /** Under the ground: seen through it. */
  under: boolean;
}
export interface Machines {
  built(solid: Built): void;
  /** What matters are made of: four squares of `side` points. */
  grain(data: Uint8Array<ArrayBuffer>, side: number): void;
  has(name: string): boolean;
  draw(view: View, name: "tunnel" | "hall", m: MachineView): void;
}

/** One length of the tunnel's lattice, in metres, and where it opens. */
const LONG = 53.45;
const MOUTH = -26.5;
/** Which length has its first magnet open, and who looks at it. */
const OPEN = 2;
/** How light is kept in a picture: by its logarithm, from almost none. The
 * script that makes them keeps the same. */
export const KEPT = { dark: 0.02, stops: 10.25, darkSpark: 0.002, stopsSpark: 11 };

const float = (x: number): string => (Number.isInteger(x) ? x.toFixed(1) : String(x));
const VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec3 place;
layout(location = 1) in vec3 way;
layout(location = 2) in float made;
layout(location = 3) in vec4 tint;
layout(location = 4) in vec2 lit;
layout(location = 5) in vec2 along;
uniform mat3 turn;
uniform vec3 shift;
uniform vec2 focal, aside, picture;
uniform float scale, near, tunnel, which;
uniform sampler2D lights, sparks;
out vec3 where, normal;
out vec2 light, skin;
out vec4 paint, given;
flat out vec2 kind;
void main() {
  kind = vec2(mod(made, 64.0), step(63.5, made));
  light = lit + 0.5 / picture;
  // Clothes and faces have no sheet: each corner is its own texel.
  given = vec4(0.0);
  if (kind.x > 13.5 && kind.x < 16.5) {
    ivec2 at = ivec2(lit * picture + 0.5);
    given = vec4(texelFetch(lights, at, 0).rgb, texelFetch(sparks, at, 0).r);
  }
  skin = along;
  paint = vec4(tint.rgb * tint.rgb, tint.a);
  vec3 p = place, n = way;
  if (tunnel > 0.5) {
    // The ring bends: each metre a little more aside.
    p.x += ${float(MOUTH)} - ${float(LONG)} * which;
    float past = max(${float(MOUTH)} - p.x, 0.0);
    p.z += past * past / 8486.0;
    n = vec3(n.x + n.z * past / 4243.0, n.y, n.z - n.x * past / 4243.0);
  }
  where = p;
  normal = n;
  vec3 q = turn * (p * scale + shift);
  gl_Position = vec4(q.xy * focal + aside * q.z, q.z - near, q.z);
}`;

/** What shines in the tunnel shows it: a round wall, the ground, the cold
 * pipe, the magnets, then the lamps, each where it is. */
const TUNNEL = `
const float STEP = ${float(LONG)} / 7.0;
// How much of a look, as wide as told, a round bar along x fills, and where.
vec2 bar(vec2 o, vec2 d, vec2 c, float r, float wide) {
  vec2 q = o - c;
  float a = max(dot(d, d), 1e-6), t = -dot(q, d) / a;
  if (t <= 0.0) return vec2(0.0);
  float w = t * wide + 0.004, off = length(q + d * t);
  return vec2(1.0 - smoothstep(r - w, r + w, off), max(t - sqrt(max(r * r - off * off, 0.0) / a), 0.0));
}
vec3 mirrored(vec3 p, vec3 r, float rough, float open) {
  float past = max(${float(MOUTH)} - p.x, 0.0);
  vec3 o = vec3(p.x, p.y, p.z - past * past / 8486.0);
  r.z += r.x * past / 4243.0;
  float wide = rough * rough * 1.1 + 0.004;
  vec2 q = o.yz - vec2(0.35, 0.72);
  float a = max(dot(r.yz, r.yz), 1e-5), b = dot(q, r.yz);
  float t = (-b + sqrt(max(b * b - a * (dot(q, q) - 3.8025), 0.0))) / a;
  bool low = false;
  if (r.y < 0.0) {
    float g = (-0.94 - o.y) / r.y;
    if (g < t) { t = max(g, 0.0); low = true; }
  }
  vec3 h = o + r * t;
  float turned = 1.0 - fract((${float(MOUTH)} - h.x) / ${float(LONG)});
  vec3 seen;
  if (low) seen = sheeted(1, vec2(clamp((h.z - 0.72) / 2.9246 + 0.5, 0.0, 1.0), turned)) * vec3(0.30, 0.295, 0.285);
  else {
    float angle = atan(h.y - 0.35, h.z - 0.72);
    if (angle < -0.78) angle += 6.2831853;
    seen = sheeted(0, vec2(clamp((angle + 0.722) / 4.5856, 0.0, 1.0), turned)) * vec3(0.38, 0.37, 0.35);
  }
  seen *= 0.318;
  float hid = 0.0;
  if (length(o.yz - vec2(0.40, -0.83)) > 0.36) {
    vec2 m = bar(o.yz, r.yz, vec2(0.40, -0.83), 0.325, wide);
    vec3 at = o + r * m.y;
    vec2 st = vec2(fract(atan(at.y - 0.40, at.z + 0.83) / 6.2831853), 1.0 - fract((${float(MOUTH)} - at.x) / ${float(LONG)}));
    if (m.x > 0.0) seen = mix(seen, sheeted(2, st) * 0.17, m.x);
    hid = m.x;
  }
  if (length(o.yz) > 0.48) {
    vec2 m = bar(o.yz, r.yz, vec2(0.0), 0.457, wide);
    float y = o.y + r.y * m.y;
    vec3 blue = vec3(0.010, 0.052, 0.215) * (0.02 + 0.55 * smoothstep(-0.2, 0.45, y)) + 0.03 * smoothstep(0.1, 0.45, y);
    seen = mix(seen, blue, m.x);
    hid = max(hid, m.x);
  }
  float s = r.y > 0.02 ? (2.12 - o.y) / r.y : -1.0;
  if (s > 0.0 && s < t + 0.4) {
    vec3 l = o + r * s;
    float x = (fract((${float(MOUTH)} - l.x) / STEP) - 0.5) * STEP, w = s * wide;
    seen += vec3(78.0, 71.0, 60.0) * met(x, 0.63, w / max(r.y, 0.15)) * met(l.z - 0.52, 0.06, w) * open * (1.0 - hid);
  }
  return seen;
}
vec3 lampward(vec3 p) {
  float past = max(${float(MOUTH)} - p.x, 0.0);
  return normalize(vec3((fract(past / STEP) - 0.5) * STEP * 0.6, 2.1 - p.y, 0.52 - p.z + past * past / 8486.0));
}
vec3 split(vec3 p) { return vec3(0.0); }
vec3 aired(vec3 c, vec3 base, vec3 p, float far) {
  c = mix(c, vec3(0.13, 0.12, 0.105), 1.0 - exp(-far * 0.0046));
  // The hall lights the last metres.
  return (c + base * vec3(0.10, 0.105, 0.115) * exp(min(0.0, p.x - ${float(MOUTH)}) * 0.10)) * 4.0;
}`;
/** And in the cavern: its walls, its lamps under the vault and under each
 * platform, the four strong ones. */
const HALL = `
const vec3 LOW = vec3(-26.5, -14.0, -15.0), HIGH = vec3(26.5, 17.0, 15.0);
const vec3 SPOTS[4] = vec3[4](vec3(-25.4, 9.6, 11.6), vec3(-25.4, 3.0, -11.6), vec3(9.0, 9.9, -12.6), vec3(9.0, 9.9, 12.6));
const vec3 SHINES[4] = vec3[4](vec3(640.0, 560.0, 455.0), vec3(128.0, 146.0, 176.0), vec3(330.0, 350.0, 380.0), vec3(300.0, 262.0, 215.0));
vec3 mirrored(vec3 p, vec3 r, float rough, float open) {
  r += vec3(1e-5) * (step(0.0, r) * 2.0 - 1.0);
  float wide = rough * rough * 1.1 + 0.004;
  vec3 far = (mix(LOW, HIGH, step(0.0, r)) - p) / r;
  float t = max(min(far.x, min(far.y, far.z)), 0.0);
  vec3 h = p + r * t, seen;
  if (t == far.y) {
    if (r.y < 0.0) seen = sheeted(0, clamp(vec2(h.z / 30.0, h.x / 53.0) + 0.5, 0.0, 1.0)) * vec3(0.215, 0.225, 0.225);
    else seen = sheeted(3, vec2(acos(clamp(h.z / 15.0, -1.0, 1.0)) / 3.14159265, clamp(h.x / 53.0 + 0.5, 0.0, 1.0))) * 0.41;
  } else if (t == far.z) {
    float s = r.z > 0.0 ? 1.0 : -1.0;
    seen = sheeted(r.z > 0.0 ? 2 : 1, clamp(vec2(0.5 - s * h.x / 53.0, (h.y + 14.0) / 25.0), 0.0, 1.0)) * 0.39;
    // Their platforms, darker.
    seen *= 0.55 + 0.45 * smoothstep(0.10, 0.16 + 0.1 * wide * t, abs(fract((h.y + 9.6) / 5.2 + 0.5) - 0.5));
  } else seen = vec3(0.40, 0.39, 0.37) * (0.55 + 0.02 * h.y);
  seen *= 0.318;
  if (r.y > 0.02) {
    float s = (16.0 - p.y) / r.y, w = s * wide / max(r.y, 0.2);
    vec3 l = p + r * s;
    float x = l.x + 22.0 - 8.8 * clamp(floor((l.x + 22.0) / 8.8 + 0.5), 0.0, 5.0);
    float z = l.z - 8.6 * clamp(floor(l.z / 8.6 + 0.5), -1.0, 1.0);
    seen += vec3(104.0, 107.0, 110.0) * met(x, 0.34, w) * met(z, 0.34, w) * open;
  }
  float s = ((r.z > 0.0 ? 13.085 : -13.085) - p.z) / r.z;
  if (s > 0.0 && s < t + 2.0) {
    vec3 l = p + r * s;
    float w = s * wide / max(abs(r.z), 0.2);
    float y = l.y + 4.88 - 5.2 * clamp(floor((l.y + 4.88) / 5.2 + 0.5), 0.0, 3.0);
    float x = l.x + 22.7 - 5.04 * clamp(floor((l.x + 22.7) / 5.04 + 0.5), 0.0, 9.0);
    seen += vec3(46.0, 42.5, 37.0) * met(y, 0.045, w) * met(x, 0.68, w) * open;
  }
  for (int i = 0; i < 4; i++) {
    vec3 to = SPOTS[i] - p;
    float d2 = dot(to, to), off = 1.0 - dot(to, r) / sqrt(d2);
    float size = 0.119 / d2, a = 0.5 * wide * wide + size;
    seen += SHINES[i] * size / a * exp(-2.0 * off / a) * open;
  }
  return seen;
}
vec3 lampward(vec3 p) { return normalize(vec3(-0.45, 1.0, 0.0)); }
// The light of the lamp over the prism on the rail (hall.peras), once through
// it: each colour turned from straight down by an angle of its own, red the
// least, violet the most, where they meet the beam beyond.
vec3 split(vec3 p) {
  vec3 d = p - vec3(-12.66, -3.53, -0.93);
  float ahead = d.x * 0.92 - d.z * 0.39, across = d.x * 0.39 + d.z * 0.92;
  if (abs(d.y + 0.75) > 0.03 || ahead < 0.6 || ahead > 3.0) return vec3(0.0);
  float hue = (atan(ahead, -d.y) - 1.065) / 0.185;
  float lit = smoothstep(-0.08, 0.06, hue) * smoothstep(1.08, 0.94, hue) * smoothstep(0.105, 0.065, abs(across));
  vec3 c = clamp(1.42 - abs(3.7 * hue - vec3(0.42, 1.55, 3.0)), 0.0, 1.0);
  c.r += 0.42 * smoothstep(0.78, 1.0, hue);
  return pow(c, vec3(1.35)) * lit * 3.2;
}
vec3 aired(vec3 c, vec3 base, vec3 p, float far) {
  return mix(c, vec3(0.10, 0.11, 0.125), 1.0 - exp(-far * 0.0040)) * 3.3;
}`;
const fragment = (world: string, noise: string, gathers: boolean): string => `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DArray;
in vec3 where, normal;
in vec2 light, skin;
in vec4 paint, given;
flat in vec2 kind;
uniform vec3 eye;
uniform vec2 picture;
uniform sampler2D lights, sparks, signs, people;
uniform sampler2DArray grain;
uniform float seen, flash, tunnel, here;
// Where the light of what is mirrored is: a first texel, how many across and
// along, and whether that lies on its side.
uniform vec4 sheets[4];
uniform vec4 lies;
out vec4 colour;
${gathers ? noise : ""}
vec3 opened(vec3 v) { return ${float(KEPT.dark)} * (exp2(v * ${float(KEPT.stops)}) - 1.0); }
vec3 sheeted(int i, vec2 st) {
  vec4 s = sheets[i];
  vec2 t = st * (s.zw - 1.0);
  return opened(texture(lights, (s.xy + (lies[i] > 0.5 ? t.yx : t) + 0.5) / picture).rgb);
}
// How much of a lamp, of half size h and d away, a look as wide as w meets.
float met(float d, float h, float w) {
  return max(min(d + w, h) - max(d - w, -h), 0.0) / (2.0 * w);
}
${world}
// A surface leaned by what is drawn on it, whichever way that lies.
vec3 leaned(vec3 n, vec2 d, vec3 p, vec2 uv) {
  vec3 px = dFdx(p), py = dFdy(p);
  vec2 ux = dFdx(uv), uy = dFdy(uv);
  vec3 a = cross(py, n), b = cross(n, px);
  vec3 t = a * ux.x + b * uy.x, s = a * ux.y + b * uy.y;
  float k = inversesqrt(max(max(dot(t, t), dot(s, s)), 1e-20));
  return normalize(n + (t * d.x + s * d.y) * k);
}
vec4 matter(vec2 at, float which) { return texture(grain, vec3(at, which)); }
void main() {
${
  gathers
    ? `  vec2 grown = gathered(where * (tunnel > 0.5 ? 1.1 : 0.33), seen);
  if (grown.x < 0.02) discard;`
    : `  vec2 grown = vec2(1.0, 0.0);`
}
  vec3 n = normalize(normal + vec3(0.0, 1e-5, 0.0)), v = normalize(eye - where);
  int as = int(kind.x + 0.5);
  float metal = kind.y, rough = paint.a;
  vec3 base = paint.rgb;
  // Until its picture has come, a light with no shadow.
  vec4 kept = kind.x > 13.5 && kind.x < 16.5 ? given : vec4(texture(lights, light).rgb, texture(sparks, light).r);
  vec3 e = mix(vec3(0.30 + 0.18 * n.y), opened(kept.rgb), here) + split(where);
  float spark = ${float(KEPT.darkSpark)} * (exp2(kept.a * ${float(KEPT.stopsSpark)}) - 1.0) * here * flash;
  vec4 g = vec4(0.5);
  float relief = 0.0;
  // How far apart two pixels are, on it.
  float fine = max(length(fwidth(skin)), 1e-5);
  if (as == 0) {
    // The wall of the tunnel, the rings it was cast in, and what has run down.
    g = matter(skin / 2.4, 0.0);
    vec4 far = matter(skin * 0.057 + 0.3, 0.0), run = matter(vec2(skin.x * 0.05, skin.y * 0.62), 0.0);
    float joint = abs(fract(skin.y / 2.5452 + 0.5) - 0.5) * 2.5452;
    base *= (0.35 + 1.3 * far.b) * (0.72 + 0.28 * smoothstep(0.0, 0.55, joint + run.b * 0.5));
    base *= 0.42 + 0.58 * smoothstep(0.004, 0.014, joint);
    base = mix(base, base * vec3(1.05, 0.98, 0.88), smoothstep(0.52, 0.7, run.b));
    // Which part of the ring this is, in large letters.
    vec2 at = vec2((skin.y - 22.95) / 2.6 + 0.5, (skin.x - 1.30) / 0.50);
    if (all(greaterThan(at, vec2(0.0))) && all(lessThan(at, vec2(1.0)))) {
      float ink = texture(signs, vec2(at.x * 0.5, 0.625 - 0.125 * at.y)).a;
      base = mix(base, vec3(0.035, 0.055, 0.10), ink * smoothstep(0.30, 0.45, g.b) * 0.85);
    }
    relief = 0.40;
  } else if (as == 1) {
    // Its ground, and the line one follows, worn where wheels go.
    g = matter(skin / 2.4, 1.0);
    vec4 far = matter(skin * 0.0875 + 0.6, 1.0);
    base *= 0.45 + 1.1 * far.b;
    rough *= 0.6 + 0.8 * far.a;
    float line = (1.0 - smoothstep(0.024, 0.028, abs(skin.x - 1.92))) * smoothstep(0.32, 0.46, g.b * 0.6 + far.b * 0.4);
    base = mix(base, vec3(0.62, 0.62, 0.59), 0.85 * line);
    base *= 0.35 + 0.65 * smoothstep(0.003, 0.009, abs(fract(skin.y / 5.0904 + 0.5) - 0.5) * 5.0904);
    relief = 0.15;
  } else if (as == 2) {
    g = matter(skin / 1.3, 3.0);
    relief = 0.10;
  } else if (as == 3) {
    // Rolled or drawn along its length.
    g = matter(skin / 0.9, 2.0);
    relief = 0.05;
  } else if (as == 7) {
    // A vessel, its name in white on its side.
    g = matter(skin / 1.3, 3.0);
    vec2 at = vec2((7.15 - skin.y) / 2.1 + 0.5, (skin.x - 0.10) / 0.185);
    if (all(greaterThan(at, vec2(0.0))) && all(lessThan(at, vec2(1.0)))) {
      float past = max(${float(MOUTH)} - where.x, 0.0);
      float one = min(floor(fract(past / ${float(LONG)}) * ${float(LONG)} / 15.66), 2.0);
      float ink = texture(signs, vec2(at.x * 0.5, (one + 1.0 - at.y) * 0.125)).a;
      base = mix(base, vec3(0.66, 0.66, 0.64), ink);
    }
    relief = 0.04;
  } else if (as == 8) {
    vec2 q = abs(fract(skin / vec2(0.033, 0.10)) - 0.5);
    base *= 1.0 - 0.95 * smoothstep(0.36, 0.30, q.x) * smoothstep(0.46, 0.43, q.y);
  } else if (as == 9) {
    // Walls cast in panels, each held by four ties.
    g = matter(skin / 2.4, 0.0);
    vec4 far = matter(skin * 0.046 + 0.3, 0.0), run = matter(skin * vec2(0.31, 0.03), 0.0);
    vec2 q = skin / vec2(2.4, 1.2), w = abs(fract(q) - 0.5);
    float seam = min((0.5 - w.x) * 2.4, (0.5 - w.y) * 1.2);
    float one = fract(sin(dot(floor(q), vec2(12.9898, 78.233))) * 43758.5453);
    base *= (0.40 + 1.2 * far.b) * (0.90 + 0.2 * one) * (0.80 + 0.4 * run.b);
    base *= 1.0 - 0.5 * (1.0 - smoothstep(0.004, 0.012 + fine, seam)) * min(0.02 / fine, 1.0);
    float tie = length(abs(w - vec2(0.25, 0.20)) * vec2(2.4, 1.2));
    base *= 1.0 - 0.6 * (1.0 - smoothstep(0.014, 0.022 + fine, tie)) * min(0.03 / fine, 1.0);
    relief = 0.4;
  } else if (as == 10) {
    // The ground of the cavern, painted, and its yellow lines.
    g = matter(skin / 3.1, 1.0);
    vec4 far = matter(skin * 0.055 + 0.6, 1.0);
    base *= 0.5 + 1.0 * far.b;
    rough *= 0.55 + 0.9 * far.a;
    float line = 1.0 - smoothstep(0.045, 0.055 + fine, abs(abs(skin.x - 15.0) - 10.2));
    base = mix(base, vec3(0.62, 0.40, 0.03), 0.8 * line * smoothstep(0.3, 0.45, g.b * 0.5 + far.b * 0.5));
    relief = 0.15;
  } else if (as == 11) {
    // Aluminium, and the bands the coils were painted with.
    vec4 worn = matter(skin.yx / 2.1, 3.0);
    float band = 1.0 - smoothstep(0.30 - fine, 0.30 + fine, abs(fract(skin.y / 1.55) - 0.5) * 1.55);
    g = mix(matter(skin.yx / 1.6, 2.0), worn, band);
    base = mix(base, vec3(0.62, 0.135, 0.012) * (0.75 + 0.5 * worn.b), band);
    metal = 1.0 - band;
    rough = mix(rough, 0.42, band);
    relief = 0.12;
  } else if (as == 12) {
    // Tubes side by side, three centimetres each, while they can be told
    // apart; from farther, that they are round makes the whole duller.
    float x = fract(skin.x / 0.03) - 0.5, much = 1.0 - smoothstep(0.18, 0.50, fine / 0.03);
    n = leaned(n, vec2(x * 1.6 * much, 0.0), where, skin);
    base *= mix(0.82, 1.0 - 0.6 * smoothstep(0.38, 0.5, abs(x)), much);
    rough = mix(0.80, rough, much);
    g = mix(vec4(0.5), matter(skin.yx / 1.1, 2.0), 0.35);
  } else if (as == 13) {
    // Leaves of iron, and of plastic between them.
    float leaf = mix(0.5, smoothstep(0.30, 0.36, abs(fract(skin.y / 0.022) - 0.5)), 1.0 - smoothstep(0.3, 0.9, fine / 0.022));
    base = mix(vec3(0.17, 0.175, 0.185), vec3(0.42, 0.40, 0.33), leaf * 0.55) * (0.35 + 0.65 * smoothstep(0.004, 0.012, skin.x));
    g = matter(skin / 0.8, 3.0);
  } else if (as == 14) {
    // Somebody: their clothes, their skin, as photographed.
    base = texture(people, skin).rgb;
    rough = max(rough, 0.38);
  } else if (as == 17) {
    base = texture(signs, skin).rgb;
    rough = 0.42;
  } else if (as == 18) {
    // Silver foil, quilted and creased.
    vec4 a = matter(skin * vec2(1.9, 1.3), 0.0), b = matter(skin.yx * 0.83 + 0.4, 2.0);
    vec2 q = abs(fract(skin / vec2(0.16, 0.21)) - 0.5);
    n = leaned(n, (a.xy - 0.5) * 2.6 + (b.xy - 0.5) * 2.0 + (q - 0.25) * 0.5, where, skin);
    g = vec4(0.5, 0.5, 0.45 + 0.1 * a.b, 0.5);
  }
  vec3 c;
  if (as == 5) c = base * 30.0;
  else if (as == 6) c = base * 5.0;
  else if (as == 19) c = base;
  else if (as == 20) {
    // Glass. Through its sides one sees what is beyond upside down, for its
    // base mirrors all of it; through its ends, straight; toward the edges,
    // more of what is before it. No lamp dazzles there: it is a small thing.
    float edge = 0.08 + 0.92 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
    bool end = abs(dot(n, vec3(0.39, 0.0, 0.92))) > 0.7;
    vec3 beyond = end ? -v : vec3(-v.x, abs(v.y) + 0.10, -v.z);
    c = mirrored(where, beyond, 0.12, 0.0) * base * (end ? 0.9 : 1.5) + vec3(0.010, 0.014, 0.013);
    c = mix(c, min(mirrored(where, reflect(-v, n), 0.05, 1.0), vec3(0.45)), edge);
    c = aired(c, vec3(0.0), where, length(eye - where));
  }
  else {
    base *= g.b * 2.0;
    rough = clamp(rough * g.a * 2.0, 0.08, 1.0);
    if (metal > 0.5 || as == 2 || as == 7) {
      // Dust lies on what looks up.
      float dust = smoothstep(0.72, 1.0, n.y) * (0.25 + 0.5 * g.b);
      base = mix(base, vec3(0.30, 0.29, 0.27), dust * 0.30);
      rough = mix(rough, 0.75, dust * 0.35);
    }
    vec3 m = relief > 0.0 ? leaned(n, (g.xy - 0.5) * 2.0 * relief, where, skin) : n;
    vec3 up = lampward(where);
    e *= clamp(1.0 + 1.5 * (dot(m, up) - dot(n, up)), 0.25, 2.0);
    // What it mirrors, by how much it does (Lazarov, 2013); a dull one
    // gathers from everywhere, as a rough wall does.
    vec3 gloss = mix(vec3(0.04), base, metal);
    vec4 r0 = rough * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04);
    float a0 = min(r0.x * r0.x, exp2(-9.28 * max(dot(m, v), 0.02))) * r0.x + r0.y;
    vec2 ab = vec2(-1.04, 1.04) * a0 + r0.zw;
    float open = smoothstep(0.02, 0.30, dot(e, vec3(0.333)));
    vec3 shown = mix(mirrored(where, reflect(-v, m), rough, open), e * 0.318, smoothstep(0.15, 1.0, rough));
    // The collision lights the whole hall, shadows and all.
    vec3 blue = vec3(0.55, 0.80, 1.0) * spark;
    c = base * (1.0 - metal) * (e + blue) * 0.318 + (shown + blue * 0.25) * (gloss * ab.x + ab.y);
    c = aired(c, base * (1.0 - metal), where, length(eye - where));
  }
  colour = vec4(c * grown.x + vec3(0.7, 0.85, 1.0) * grown.y * 0.10, grown.x);
}`;

export function machines(
  gl: WebGL2RenderingContext,
  make: ReturnType<typeof programs>,
  pictures: Pictures,
  noise: string,
  near: number,
): Machines {
  const made = new Map<string, Program>();
  /** A solid that is whole needs no grain cut away: a card then knows sooner
   * what is hidden. */
  const program = (name: "tunnel" | "hall", gathers: boolean): Program => {
    const key = `${name} ${String(gathers)}`;
    let p = made.get(key);
    if (p === undefined) {
      p = make(VERTEX, fragment(name === "tunnel" ? TUNNEL : HALL, noise, gathers));
      made.set(key, p);
    }
    p.use();
    return p;
  };
  interface Held extends Omit<Built, "points" | "faces"> {
    array: WebGLVertexArrayObject;
    /** Where each layer begins, in bytes, and how many corners it asks. */
    parts: [number, number][];
  }
  const held = new Map<string, Held>();
  let matter: WebGLTexture | null = null;
  let words: WebGLTexture | null = null;
  const finer = gl.getExtension("EXT_texture_filter_anisotropic");
  const smoothly = (target: number): void => {
    gl.generateMipmap(target);
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (finer !== null) gl.texParameteri(target, finer.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  };
  return {
    built(solid) {
      const array = gl.createVertexArray();
      gl.bindVertexArray(array);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, solid.points, gl.STATIC_DRAW);
      for (const [place, size, kind, normal, from] of [
        [0, 3, gl.FLOAT, false, 0],
        [1, 3, gl.BYTE, true, 12],
        [2, 1, gl.UNSIGNED_BYTE, false, 15],
        [3, 4, gl.UNSIGNED_BYTE, true, 16],
        [4, 2, gl.UNSIGNED_SHORT, true, 20],
        [5, 2, gl.FLOAT, false, 24],
      ] as const) {
        gl.enableVertexAttribArray(place);
        gl.vertexAttribPointer(place, size, kind, normal, 32, from);
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, solid.faces, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      let from = 0;
      const parts = solid.layers.map((many): [number, number] => {
        const part: [number, number] = [12 * from, 3 * many];
        from += many;
        return part;
      });
      const { name, layers, side, rows, marks } = solid;
      held.set(name, { name, layers, side, rows, marks, array, parts });
    },
    grain(data, side) {
      matter = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, matter);
      gl.texImage3D(
        gl.TEXTURE_2D_ARRAY,
        0,
        gl.RGBA8,
        side,
        side,
        4,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        data,
      );
      smoothly(gl.TEXTURE_2D_ARRAY);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
      words = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, words);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, signs());
      smoothly(gl.TEXTURE_2D);
    },
    has: (name) => matter !== null && held.has(name),
    draw(view, name, m) {
      const solid = held.get(name);
      if (solid === undefined || matter === null) return;
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      if (m.under) gl.clear(gl.DEPTH_BUFFER_BIT);
      if (m.seen < 1) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      } else gl.disable(gl.BLEND);
      const p = program(name, m.seen < 1);
      gl.uniform2fv(p("focal"), view.focal);
      gl.uniform2fv(p("aside"), view.aside);
      gl.uniform2f(p("picture"), solid.side, solid.rows);
      gl.uniformMatrix3fv(p("turn"), false, m.turn);
      gl.uniform3fv(p("shift"), m.shift);
      gl.uniform3fv(p("eye"), m.eye);
      const photo = `light-${name}`;
      for (const [key, value] of Object.entries({
        scale: m.scale,
        near,
        seen: m.seen,
        // Its light falls in the hall alone.
        flash: name === "hall" ? m.flash : 0,
        tunnel: name === "tunnel" ? 1 : 0,
        here: pictures.here(photo),
      }))
        gl.uniform1f(p(key), value);
      const marks = Array.from({ length: 4 }, (_, i) => solid.marks.slice(5 * i, 5 * i + 5));
      gl.uniform4fv(
        p("sheets"),
        marks.flatMap(([x = 0, y = 0, u = 1, v = 1]) => [x, y, u, v]),
      );
      gl.uniform4fv(
        p("lies"),
        marks.map((s) => s[4] ?? 0),
      );
      for (const [i, key, target, texture] of [
        [0, "lights", gl.TEXTURE_2D, pictures.get(photo)],
        [1, "sparks", gl.TEXTURE_2D, pictures.get("light-spark")],
        [2, "signs", gl.TEXTURE_2D, words],
        [3, "grain", gl.TEXTURE_2D_ARRAY, matter],
        [4, "people", gl.TEXTURE_2D, pictures.get("people")],
      ] as const) {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(target, texture);
        gl.uniform1i(p(key), i);
      }
      gl.enable(gl.CULL_FACE);
      gl.frontFace(gl.CW);
      gl.bindVertexArray(solid.array);
      const layer = (which: number): void => {
        const [from, many] = solid.parts[which] ?? [0, 0];
        if (many > 0) gl.drawElements(gl.TRIANGLES, many, gl.UNSIGNED_INT, from);
      };
      if (name === "hall") {
        layer(0);
        layer(1);
      } else {
        // The length one is in, the next, up to the mouth; and the one behind.
        const own = Math.max(0, Math.floor((MOUTH - m.eye[0]) / LONG));
        for (let k = own; k >= -1; k--) {
          const which = k < 0 ? own + 1 : k;
          if (k < 0 && which * LONG - (MOUTH - m.eye[0]) > 14) break;
          gl.uniform1f(p("which"), which);
          layer(0);
          if (Math.abs(which - own) < 2) layer(1);
          layer(which === OPEN ? 3 : 2);
        }
        // The day at its end, for who is inside: from outside one sees through.
        const past = Math.max(0, MOUTH - m.eye[0]);
        const aside = m.eye[2] - (past * past) / 8486 - 0.72;
        if (Math.hypot(m.eye[1] - 0.35, aside) < 1.95) {
          gl.uniform1f(p("which"), 0);
          layer(4);
        }
      }
      gl.disable(gl.CULL_FACE);
      // Its units are others' too, for pictures of another kind.
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
      gl.activeTexture(gl.TEXTURE0);
    },
  };
}

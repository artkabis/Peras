import { machines, type Machines } from "./machine.ts";
import type { Pictures } from "./pictures.ts";
import { glow } from "./light.ts";
import { NEAR, programs, type Program, type View } from "./scene.ts";
import { shores, type Shore } from "./shore.ts";
import type { Mat3, Vec3 } from "./space.ts";
import { LAND } from "./land.ts";

// What is solid in the journey, each drawn by its own law under the points:
// the sky as it is, the Sun, the planets, the Earth and its air, the country
// of Geneva, the machine. Every place and way is before the eye: x to the
// right, y up, z away. A solid does not fade in: it gathers, grain by grain,
// where the points come.

const NOISE = `
float lattice3(vec3 p) {
  uvec3 q = uvec3(ivec3(p)) * uvec3(1597334673u, 3812015801u, 2798796415u);
  uint n = (q.x ^ q.y ^ q.z) * 1597334673u;
  return float(n ^ (n >> 16)) * 2.3283064e-10;
}
float noise(vec3 x) {
  vec3 i = floor(x), f = x - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(lattice3(i), lattice3(i + vec3(1, 0, 0)), f.x), mix(lattice3(i + vec3(0, 1, 0)), lattice3(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(lattice3(i + vec3(0, 0, 1)), lattice3(i + vec3(1, 0, 1)), f.x), mix(lattice3(i + vec3(0, 1, 1)), lattice3(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
float clouded(vec3 p) { return 0.5 * noise(p) + 0.27 * noise(p * 2.1 + 7.0) + 0.15 * noise(p * 4.3 + 3.0) + 0.08 * noise(p * 8.7); }
// How much of a place has gathered, and the light at its edge.
vec2 gathered(vec3 p, float seen) {
  if (seen >= 1.0) return vec2(1.0, 0.0);
  float n = 0.55 * noise(p) + 0.25 * noise(p * 5.0) + 0.20 * noise(p * 23.0);
  float s = seen * 1.5 - 0.25;
  return vec2(smoothstep(n - 0.25, n + 0.25, s), smoothstep(0.10, 0.0, abs(n - s)) * seen * (1.0 - seen) * 4.0);
}`;
/** Outside the picture. `vec4(2.0)` is not: divided by its last number, it is
 * the picture's corner, where every star behind the eye once shone. */
const NOWHERE = "vec4(2.0, 2.0, 2.0, 1.0)";
const WINDOW = `#version 300 es
precision highp float;
uniform vec2 focal, aside;
uniform vec3 centre;
uniform float reach;
out vec3 ray;
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  // Around a small thing, a square before the eye; around a large one, all.
  bool small = centre.z > 2.2 * reach;
  float d2 = dot(centre, centre);
  float wide = reach * 1.03 / sqrt(max(1.0 - reach * reach / d2, 0.05)) * (1.0 + reach * length(centre.xy) / d2);
  vec3 q = small ? centre + vec3(c * wide, 0.0) : vec3((c - aside) / focal, 1.0);
  ray = q;
  gl_Position = small ? vec4(q.xy * focal + aside * q.z, 0.0, q.z) : vec4(c, 0.0, 1.0);
}`;
const DRAWN = `#version 300 es
precision highp float;
precision highp int;
in vec3 ray;
out vec4 colour;
uniform float seen, time;
${NOISE}
float deep(float z) { return clamp(1.0 - ${String(NEAR)} / max(z, ${String(NEAR)}), 0.0, 1.0); }
`;
/** The sky, in the frame of its poles: right ascension 0 in the middle. */
const SKY = `${DRAWN}
uniform mat3 back;
uniform sampler2D sky;
void main() {
  vec3 d = back * normalize(ray);
  vec2 uv = vec2(atan(d.y, d.x) / 6.2831853 + 0.5, 0.5 - asin(clamp(d.z, -1.0, 1.0)) / 3.14159265);
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  dx.x -= round(dx.x);
  dy.x -= round(dy.x);
  vec3 c = textureGrad(sky, uv, dx, dy).rgb;
  colour = vec4(c * vec3(0.055, 0.055, 0.065) * seen, 1.0);
}`;
const STARS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 at;
layout(location = 1) in vec2 light_;
uniform vec2 focal, aside;
uniform mat3 turn;
uniform float seen, time, narrow;
out vec3 tint;
void main() {
  vec4 star = vec4(at, light_);
  float a = (star.x - 0.5) * 6.2831853, b = (0.5 - star.y) * 3.14159265;
  vec3 q = turn * vec3(cos(b) * cos(a), cos(b) * sin(a), sin(b));
  float light = exp2(star.z * 14.0 - 8.0);
  // Its colour is its heat, from red to blue.
  float warm = (star.w - 0.5) * 3.0;
  vec3 c = mix(vec3(0.72, 0.84, 1.0), vec3(1.0, 0.72, 0.46), smoothstep(-0.8, 1.1, warm));
  float beat = 1.0 + 0.10 * sin(time * (2.0 + 3.0 * fract(star.x * 917.0)) + star.y * 900.0);
  float size = clamp(pow(light, 0.34) * narrow / 420.0, 1.5, narrow / 90.0);
  tint = c * seen * beat * min(light * 0.55, 0.12 * pow(light, 0.45) + 0.10) * 2.4 / max(size / 1.8, 1.0);
  gl_PointSize = size;
  gl_Position = q.z < 0.01 ? ${NOWHERE} : vec4(q.xy * focal + aside * q.z, q.z * 0.99999, q.z);
}`;
const STAR = `#version 300 es
precision mediump float;
in vec3 tint;
out vec4 colour;
void main() {
  vec2 d = gl_PointCoord * 2.0 - 1.0;
  float f = max(0.0, 1.0 - dot(d, d));
  colour = vec4(tint * f * f * 1.8, 0.0);
}`;
/** The galaxies of the cluster, each a picture of a true one. */
const GALAXIES = `#version 300 es
precision highp float;
layout(location = 0) in vec3 place;
layout(location = 1) in vec2 own;
uniform vec2 focal, aside;
uniform mat3 way;
uniform vec3 from;
uniform float shell;
out vec2 uv;
out vec3 tint;
void main() {
  float id = float(gl_InstanceID);
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  // Where they are, or all so far that only their direction is left.
  vec3 q = way * (shell > 0.0 ? normalize(place + vec3(1e-5)) * shell : place) + from;
  float size = shell > 0.0 ? shell * own.x * (0.8 + 3.0 * fract(id * 0.71)) : own.x * length(way[0]);
  // Each turned its own way in the plane of the sky.
  float a = fract(id * 0.61803) * 6.2831853;
  vec2 d = mat2(cos(a), sin(a), -sin(a), cos(a)) * c * size;
  int cell = int(own.y + 0.5);
  // One picture and no neighbour's light.
  uv = (vec2(cell % 4, cell / 4) + 0.5 + vec2(c.x, -c.y) * 0.485) / vec2(4.0, 3.0);
  vec3 old = vec3(1.0, 0.80, 0.55), young = vec3(1.0, 0.98, 1.0);
  tint = (cell >= 7 && cell <= 9 ? old : young) * smoothstep(0.02, 0.10, q.z) * (0.6 + 0.8 * fract(id * 0.387));
  gl_Position = q.z < 0.02 ? ${NOWHERE} : vec4((q.xy + d) * focal + aside * q.z, 0.0, q.z);
}`;
const GALAXY = `#version 300 es
precision mediump float;
in vec2 uv;
in vec3 tint;
out vec4 colour;
uniform sampler2D atlas;
uniform float seen;
void main() { colour = vec4(texture(atlas, uv).rgb * tint * seen * 1.9, 0.0); }`;
/** The Sun: its face darker toward the edge, its grains, its crown. */
const SUN = `${DRAWN}
uniform vec3 centre;
uniform float r, photo;
uniform mat3 back;
uniform sampler2D face;
void main() {
  vec3 rd = normalize(ray);
  float b = dot(centre, rd);
  vec3 off = rd * b - centre;
  float miss = length(off) / r;
  float edge = fwidth(miss);
  float cover = clamp((1.0 - miss) / edge + 0.5, 0.0, 1.0);
  float angle = atan(off.y, off.x);
  float rays = 0.55 + 0.9 * noise(vec3(cos(angle) * 3.0, sin(angle) * 3.0, time * 0.05)) * noise(vec3(cos(angle) * 9.0, sin(angle) * 9.0, 4.0 - time * 0.03));
  vec3 c = vec3(1.0, 0.52, 0.20) * (0.85 * exp(-(miss - 1.0) * 4.2) + 0.16 * rays / (miss * miss)) * smoothstep(4.9, 2.0, miss);
  if (miss < 1.0) {
    float h = sqrt(1.0 - miss * miss);
    vec3 n = back * ((off - rd * h * r) / r);
    float grain = clouded(n * 9.0 + vec3(0.0, time * 0.06, 0.0)) * 0.6 + noise(n * 34.0 + time * 0.12) * 0.4;
    float spot = smoothstep(0.70, 0.80, noise(n * 3.1 + 5.0)) * smoothstep(0.75, 0.3, abs(n.y));
    vec3 drawn = mix(vec3(1.0, 0.36, 0.08), vec3(1.0, 0.78, 0.42), smoothstep(0.25, 0.75, grain)) * (1.0 - 0.7 * spot);
    c = mix(c, drawn * 2.6 * (0.42 + 0.58 * h) * (1.0 - photo), cover);
  }
  // As the Solar Dynamics Observatory sees it in the far ultraviolet, its
  // loops standing out of it; its light, white to an eye, is under them.
  vec2 at = vec2(off.x, -off.y) / r * 0.3955;
  if (photo > 0.0 && max(abs(at.x), abs(at.y)) < 0.5) {
    vec3 seenBy = texture(face, at + 0.5).rgb * smoothstep(0.5, 0.44, length(at));
    float h = sqrt(max(1.0 - miss * miss, 0.0));
    c += photo * (seenBy * vec3(3.6, 3.0, 2.2) + vec3(1.0, 0.42, 0.10) * 0.62 * (0.35 + 0.65 * h) * cover);
  }
  colour = vec4(c * seen, cover * seen);
  gl_FragDepth = cover > 0.5 ? deep(centre.z) : 1.0;
}`;
/** The first light, the map of the Planck satellite on the ball of the sky:
 * from blue, a hundred-thousandth colder, to orange, as much warmer. */
const FIRST = `${DRAWN}
uniform vec3 centre;
uniform float r;
uniform mat3 back;
uniform sampler2D map;
vec3 warmth(float t) {
  vec3 c = mix(vec3(0.010, 0.050, 0.42), vec3(0.07, 0.30, 0.85), smoothstep(0.0, 0.30, t));
  c = mix(c, vec3(0.80, 0.78, 0.62), smoothstep(0.26, 0.52, t));
  c = mix(c, vec3(1.0, 0.38, 0.05), smoothstep(0.50, 0.76, t));
  return mix(c, vec3(0.62, 0.05, 0.01), smoothstep(0.76, 1.0, t));
}
void main() {
  vec3 rd = normalize(ray);
  float b = dot(centre, rd);
  vec3 off = rd * b - centre;
  float miss = length(off);
  float cover = clamp((r - miss) / fwidth(miss) + 0.5, 0.0, 1.0);
  if (cover <= 0.0) discard;
  float h = sqrt(max(r * r - miss * miss, 0.0));
  vec3 n = (off - rd * h) / r;
  vec3 m = back * n;
  vec2 uv = vec2(atan(m.z, m.x) / 6.2831853 + 0.5, 0.5 - asin(clamp(m.y, -1.0, 1.0)) / 3.14159265);
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  dx.x -= round(dx.x);
  dy.x -= round(dy.x);
  float t = textureGrad(map, uv, dx, dy).r;
  float edge = 1.0 - max(dot(n, -rd), 0.0);
  vec3 c = warmth(t) * (0.85 - 0.45 * edge) + vec3(1.0, 0.70, 0.36) * 0.55 * pow(edge, 4.0);
  vec2 g = gathered(m * 5.0, seen);
  colour = vec4(c * 1.25 * g.x, g.x) * cover;
  gl_FragDepth = g.x * cover > 0.5 ? deep((b - h) * rd.z) : 1.0;
}`;
/** A black hole that does not turn, by the way light goes around it in the
 * curved space of Schwarzschild. Every such way was followed once, by
 * bend.peras, and is held in a table: a pixel asks it where its light crossed
 * the disc, once, twice, three times, and whether it comes from the sky or
 * from nowhere. Lengths are in radii of the hole. */
const HOLE = `${DRAWN}
uniform vec3 centre;
uniform float rs;
uniform mat3 back;
uniform sampler2D ways;
uniform vec3 heat[24];
// How much the disc shines of a star it has just taken.
uniform float fed;
// The colour of what glows at a heat, from 1,000 to 40,000 kelvins.
vec3 hot(float kelvin) {
  float x = clamp(log(kelvin / 1000.0) / 3.6889, 0.0, 0.9999) * 23.0;
  int i = int(x);
  return mix(heat[i], heat[i + 1], x - float(i));
}
// Stars drawn at random: this sky is not ours.
vec3 sky(vec3 d) {
  vec3 c = vec3(0.0);
  for (int k = 0; k < 2; k++) {
    float n = k == 0 ? 26.0 : 61.0;
    vec3 p = d * n + float(k) * 17.0;
    vec3 cell = floor(p);
    vec3 at = vec3(lattice3(cell), lattice3(cell + 31.0), lattice3(cell + 57.0)) * 0.7 + 0.15;
    float light = lattice3(cell + 83.0);
    float near = length(p - cell - at);
    float shown = pow(light, 14.0) * (k == 0 ? 3.4 : 1.2);
    c += shown * exp(-near * near * 260.0) * mix(vec3(1.0, 0.74, 0.5), vec3(0.7, 0.84, 1.0), lattice3(cell + 11.0));
  }
  float veil = clouded(d * 2.6 + 3.0);
  return c + vec3(0.026, 0.018, 0.016) * veil * veil * smoothstep(0.75, 0.0, abs(d.y + 0.25 * d.x));
}
// The disc where a ray crosses it: its light, and how much it hides. 'turn'
// is the ray's own turning around the axis.
vec4 disc(vec3 c, float r, float turn) {
  float fast = sqrt(0.5 / (r * r * r));
  // What moves toward the eye is bluer and brighter; what is deep, redder.
  float shift = sqrt(max(1.0 - 1.5 / r, 0.0)) / (1.0 - fast * turn);
  float warm = pow(3.0 / r, 0.75) * pow(max(1.0 - sqrt(3.0 / r), 0.0), 0.25) / 0.488;
  float around = atan(c.z, c.x);
  // Its streaks are drawn out by the turning; begun again before they are
  // too thin, one set over another.
  float n = 0.0;
  for (int k = 0; k < 2; k++) {
    float age = fract(time * 0.045 + 0.5 * float(k));
    float a = around + fast * (age - 0.5) * 95.0;
    vec3 q = vec3(cos(a) * 2.2, sin(a) * 2.2, r * 1.9 + 40.0 * float(k));
    n += (1.0 - abs(2.0 * age - 1.0)) * (0.62 * noise(q) + 0.38 * noise(q * vec3(2.3, 2.3, 2.9)));
  }
  float power = warm * shift;
  power *= power;
  float cover = smoothstep(2.95, 3.35, r) * smoothstep(15.0, 8.5, r);
  vec3 light = hot(5400.0 * warm * shift * (1.0 + 0.22 * fed)) * power * power * (0.10 + 3.4 * n * n * n) * 4.2 * (1.0 + 1.5 * fed);
  // Held where white is white: more would only fog the shadow beside it.
  return vec4(min(light * (0.42 + 0.55 * n), 4.0 + 3.0 * fed), 0.80 + 0.20 * n) * cover;
}
// The table: a column for each distance a ray would pass at, those that fall
// in then those that pass by; the angle turned goes down it, and the whole
// angle, to the nearest point or to the hole, is its last row.
const float EDGE = 2.5980762, HALF_TURN = 3.14159265;
float column(float b, bool falls, float wide) {
  float q = falls ? 1.0 - b / EDGE : 1.0 - EDGE / b;
  float s = sqrt(min(-log(max(q, 1e-5)) / 11.512925, 1.0));
  return (0.5 + (falls ? 0.0 : 0.5 * wide) + s * (0.5 * wide - 1.0)) / wide;
}
float held(float x, float y) {
  vec2 two = textureLod(ways, vec2(x, y), 0.0).rg;
  return two.r + two.g;
}
// What a ray meets, and how much of it is no empty sky; 'own' is how much of
// that sky the hole brings with it.
vec4 followed(vec3 rd, float own) {
  vec3 x = back * (-centre) / rs;
  vec3 v = back * rd;
  float far = length(x);
  if (dot(x, v) > 0.0) return vec4(sky(v) * own, 0.0);
  // The ray stays in a plane: 'eye' is its way to the eye, 'on' across it.
  vec3 eye = x / far;
  vec3 spin = cross(x, v);
  float side = max(length(spin), 1e-4);
  vec3 on = cross(spin, eye) / side;
  float b = inversesqrt(1.0 / (side * side) - 1.0 / (far * far * far));
  bool falls = b < EDGE;
  vec2 size = vec2(textureSize(ways, 0));
  float at = column(b, falls, size.x);
  float half_ = held(at, 1.0 - 0.5 / size.y);
  float whole = falls ? half_ : 2.0 * half_;
  // The angle it had turned when it met the eye, to the first order in b.
  float t = asin(min(b / far, 0.999)), c = cos(t);
  float met = t - (1.0 / c + c - 2.0) / (2.0 * b);
  // The first angle, after the eye, at which the plane cuts the disc's.
  float first = atan(-eye.y, on.y);
  if (first <= 0.0) first += HALF_TURN;
  vec4 sum = vec4(0.0);
  for (int k = 0; k < 3; k++) {
    float turned = first + HALF_TURN * float(k);
    if (b > 16.0 || met + turned >= whole || sum.a > 0.98) break;
    // It leaves as it came.
    float part = (met + turned) / half_;
    part = part > 1.0 ? 2.0 - part : part;
    float u = held(at, (0.5 + part * (size.y - 2.0)) / size.y);
    float r = falls ? 1.0 / u : b / u;
    if (r > 2.95 && r < 15.0)
      sum += (1.0 - sum.a) * disc(r * (cos(turned) * eye + sin(turned) * on), r, -spin.y);
  }
  float left = whole - met;
  vec3 behind = falls ? vec3(0.0) : sky(cos(left) * eye + sin(left) * on) * own;
  return vec4(sum.rgb + (1.0 - sum.a) * behind, falls ? 1.0 : sum.a);
}
void main() {
  vec3 rd = normalize(ray);
  float miss = length(rd * dot(centre, rd) - centre) / rs;
  // Small, it is alone in what is around it; near, it has a sky of its own.
  float own = smoothstep(0.006, 0.02, rs) * smoothstep(26.0, 14.0, miss * smoothstep(0.045, 0.02, rs));
  vec4 c;
  // At the edge of the shadow light has gone round the hole, and what it
  // shows is thinner than a pixel: four rays for one.
  if (abs(miss - 2.8) < 0.45) {
    vec3 dx = dFdx(ray) * 0.125, dy = dFdy(ray) * 0.125;
    c = 0.25 * (followed(normalize(ray + dx + 3.0 * dy), own) + followed(normalize(ray - 3.0 * dx + dy), own)
      + followed(normalize(ray + 3.0 * dx - dy), own) + followed(normalize(ray - dx - 3.0 * dy), own));
  } else c = followed(rd, own);
  colour = vec4(c.rgb, max(c.a, 0.85 * own)) * seen;
  gl_FragDepth = c.a * seen > 0.5 ? deep(centre.z) : 1.0;
}`;
/** A quasar's jets, a picture of true ones: sheets around their axis, each
 * seen as much as it faces the eye. */
const SHEAF = `#version 300 es
precision highp float;
uniform vec2 focal, aside;
uniform mat3 way;
uniform vec3 at;
uniform float level;
out vec2 uv;
out float deep;
out float facing;
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) - 0.5;
  uv = vec2(c.x + 0.5, 0.5 - c.y);
  vec3 side = vec3(cos(level), 0.0, sin(level));
  vec3 q = way * (side * c.x * 0.625 + vec3(0.0, c.y, 0.0)) + at;
  deep = q.z;
  facing = abs(normalize(way * vec3(-sin(level), 0.0, cos(level))).z);
  gl_Position = vec4(q.xy * focal + aside * q.z, q.z - ${String(2 * NEAR)}, q.z);
}`;
const SHEAVES = `#version 300 es
precision highp float;
in vec2 uv;
in float deep;
in float facing;
out vec4 colour;
uniform sampler2D disc;
uniform float seen, share;
void main() {
  vec3 c = texture(disc, uv).rgb;
  colour = vec4(pow(c, vec3(1.15)) * facing * facing * facing * seen * share * smoothstep(${String(NEAR)}, 0.12, deep), 0.0);
}`;
/** A planet or the Moon, lit by the Sun where it is; and rings. */
const BALL = `${DRAWN}
uniform vec3 centre, sun;
uniform float r, gas, ringed, photo;
uniform mat3 back;
uniform sampler2D face;
uniform vec3 plain;
// The rings of Saturn by their distance from its middle, in its radii: what
// the light meets there.
float ring(float d) {
  float c = smoothstep(1.235, 1.26, d) * smoothstep(1.53, 1.50, d) * 0.22;
  float b = smoothstep(1.51, 1.56, d) * smoothstep(1.955, 1.94, d) * 0.95;
  float a = smoothstep(2.02, 2.035, d) * smoothstep(2.275, 2.265, d) * 0.62 * (1.0 - 0.8 * smoothstep(0.008, 0.0, abs(d - 2.214)));
  float fine = 0.72 + 0.28 * noise(vec3(d * 90.0, 1.5, 2.5)) + 0.18 * noise(vec3(d * 260.0, 8.5, 2.5));
  return (a + b + c) * fine;
}
void main() {
  vec3 rd = normalize(ray);
  float b = dot(centre, rd);
  vec3 off = rd * b - centre;
  float miss = length(off);
  float edge = fwidth(miss);
  float cover = clamp((r - miss) / edge + 0.5, 0.0, 1.0);
  vec3 toSun = normalize(sun - centre);
  vec3 c = vec3(0.0);
  float t = 1e9;
  if (miss < r) {
    float h = sqrt(r * r - miss * miss);
    t = b - h;
    vec3 n = (off - rd * h) / r;
    vec3 m = back * n;
    vec2 uv = vec2(atan(m.z, m.x) / 6.2831853 + 0.5, 0.5 - asin(clamp(m.y, -1.0, 1.0)) / 3.14159265);
    vec2 dx = dFdx(uv), dy = dFdy(uv);
    dx.x -= round(dx.x);
    dy.x -= round(dy.x);
    vec3 ground = mix(plain * (0.75 + 0.5 * clouded(m * vec3(2.0, mix(3.0, 11.0, gas), 2.0))), textureGrad(face, uv, dx, dy).rgb, photo);
    float light = dot(n, toSun);
    // Air softens the limit of the day; bare ground does not.
    float day = mix(max(light, 0.0), smoothstep(-0.14, 1.0, light), gas);
    if (ringed > 0.5) {
      vec3 pole = vec3(0.0, 1.0, 0.0) * back;
      float down = dot(n, pole) / dot(toSun, pole);
      if (down < 0.0) day *= 1.0 - 0.75 * ring(length(n - toSun * down));
    }
    float rim = pow(1.0 - max(dot(n, -rd), 0.0), 3.0);
    c = ground * day * 3.4 * mix(1.0, 1.0 - 0.45 * rim, gas) + ground * 0.012;
  }
  vec4 all = vec4(c, 1.0) * cover;
  float z = cover > 0.5 ? t * rd.z : 1e6;
  if (ringed > 0.5) {
    vec3 pole = vec3(0.0, 1.0, 0.0) * back;
    float s = dot(centre, pole) / dot(rd, pole);
    vec3 p = (rd * s - centre) / r;
    float o = s > 0.0 ? ring(length(p)) : 0.0;
    if (o > 0.001) {
      // The planet's shadow lies across them; lit from behind, they glow less.
      float along = dot(p, toSun);
      float shade = along < 0.0 ? smoothstep(0.97, 1.03, length(p - toSun * along)) : 1.0;
      float side = dot(pole, toSun) * dot(pole, -rd) > 0.0 ? 1.0 : 0.35;
      vec4 band = vec4(vec3(0.90, 0.78, 0.60) * 1.5 * side * (0.06 + 0.94 * shade), 1.0) * o;
      all = s < t || cover < 0.01 ? band + all * (1.0 - band.a) : all + band * (1.0 - all.a);
    }
  }
  colour = all * seen;
  gl_FragDepth = deep(z);
}`;
/** The Earth: its ground by day and by night, its clouds and their shadows,
 * the Sun on its water, and its air, light by light along the way of the eye
 * (Rayleigh and Mie, the depth of the air by Chapman's function). The point
 * the eye looks at is on its ground: every length is counted from there, so
 * that a metre is still a metre from 26,000 km. In radii of the Earth. */
const GLOBE = `${DRAWN}
uniform vec3 at, up, east, north, sun;
uniform float big, cloudy, photo, lamps, relief, low;
uniform vec2 home;
uniform sampler2D day, night, shape, cloud, near0, near1;
uniform vec2 half_, has;
const vec3 AIR = vec3(0.0464, 0.108, 0.265);
const float DUST = 0.011;
const float TALL = 0.0021, LOW = 0.00035;
// The air along a way from a height, as many times what is overhead.
float chapman(float x, float h, float c) {
  float s = sqrt(x + h);
  if (c >= 0.0) return s / (s * c + 1.0) * exp(-h);
  float x0 = sqrt(max(1.0 - c * c, 0.0)) * (x + h);
  return 2.0 * sqrt(x0) * exp(min(x - x0, 60.0)) - s / (1.0 - s * c) * exp(-h);
}
vec3 light(vec3 p, float high) {
  float c = dot(normalize(up + p), sun);
  float r = min(chapman(1.0 / TALL, high / TALL, c), 1e4);
  float m = min(chapman(1.0 / LOW, high / LOW, c), 1e4);
  return exp(-(AIR * r + DUST * 1.1 * m));
}
vec2 where(vec3 n) {
  // From the ground's own way (east, up, north) to longitude and latitude.
  float pole = n.y * sin(home.y) + n.z * cos(home.y);
  float out_ = n.y * cos(home.y) - n.z * sin(home.y);
  return vec2((home.x + atan(n.x, out_)) / 6.2831853 + 0.5, 0.5 - asin(clamp(pole, -1.0, 1.0)) / 3.14159265);
}
float glow(vec2 uv, vec2 dx, vec2 dy) { return textureGrad(cloud, uv, dx, dy).r; }
void main() {
  vec3 rd = normalize(ray);
  vec3 a = at / big;
  // From the middle of the Earth to the eye: up - a.
  float b = dot(up - a, rd);
  float c = dot(a, a) - 2.0 * dot(up, a);
  float disc = b * b - c;
  float gap = disc / (sqrt(max(1.0 + c - b * b, 0.0)) + 1.0);
  float edge = max(fwidth(gap), 1e-9);
  float cover = b < 0.0 ? clamp(gap / edge + 0.5, 0.0, 1.0) : 0.0;
  float t = 1e9;
  vec3 ground = vec3(0.0);
  float far = -b;
  if (disc > 0.0 && b < 0.0) {
    t = c / (-b + sqrt(disc));
    vec3 p = rd * t - a;
    vec3 n = up + p;
    vec3 l = vec3(dot(p, east), dot(p, up), dot(p, north));
    vec3 own = l + vec3(0.0, 1.0, 0.0);
    vec2 uv = where(own);
    vec2 dx = dFdx(uv), dy = dFdy(uv);
    dx.x -= round(dx.x);
    dy.x -= round(dy.x);
    vec3 earth = textureGrad(day, uv, dx, dy).rgb;
    vec3 form = textureGrad(shape, uv, dx, dy).rgb;
    float water = form.r;
    // Nearer pictures of the same ground, seen from straight above Geneva.
    if (own.y > 0.0) {
      for (int i = 0; i < 2; i++) {
        vec2 q = l.xz / (2.0 * half_[i]);
        float inside = smoothstep(0.5, 0.40, max(abs(q.x), abs(q.y))) * has[i];
        vec2 v = vec2(q.x + 0.5, 0.5 - q.y);
        vec3 nearer = i == 0 ? texture(near0, v).rgb : texture(near1, v).rgb;
        if (inside > 0.0) earth = mix(earth, nearer, inside);
      }
    }
    // The ground leans where its height changes.
    vec2 step_ = vec2(1.0 / 2048.0, 1.0 / 1024.0);
    float hx = textureGrad(shape, uv + vec2(step_.x, 0.0), dx, dy).g - textureGrad(shape, uv - vec2(step_.x, 0.0), dx, dy).g;
    float hy = textureGrad(shape, uv + vec2(0.0, step_.y), dx, dy).g - textureGrad(shape, uv - vec2(0.0, step_.y), dx, dy).g;
    vec3 pole = up * sin(home.y) + north * cos(home.y);
    vec3 e = normalize(cross(pole, n) + vec3(1e-6));
    vec3 no = cross(n, e);
    vec3 lean = normalize(n - relief * (e * hx - no * hy));
    float sunny = dot(lean, sun);
    float flat_ = dot(n, sun);
    vec3 lit = light(p, 0.0);
    vec3 half0 = normalize(sun - rd);
    float glint = pow(max(dot(n, half0), 0.0), 140.0) * 1.8 + pow(max(dot(n, half0), 0.0), 18.0) * 0.10;
    vec3 drawn = mix(vec3(0.02, 0.05, 0.12), vec3(0.12, 0.14, 0.06), step(0.5, 1.0 - water));
    earth = mix(drawn, earth, photo);
    // The sea is darker than its picture, but where the Sun is in it.
    earth = mix(earth, earth * vec3(0.55, 0.68, 0.85), water * photo);
    ground = earth * (max(sunny, 0.0) * lit * 3.3 + 0.06 * smoothstep(-0.1, 0.4, flat_) * vec3(0.5, 0.7, 1.0));
    ground += water * glint * lit * smoothstep(-0.02, 0.1, flat_);
    // The towns, once the Sun has gone.
    float towns = textureGrad(night, uv, dx, dy).r;
    ground += towns * vec3(1.0, 0.68, 0.34) * lamps * 7.0 * smoothstep(0.06, -0.12, flat_);
    if (cloudy > 0.0) {
      vec2 toward = vec2(dot(sun, e), -dot(sun, no)) * 0.0011;
      float over = glow(uv, dx, dy) * cloudy;
      float shadow = glow(uv + toward, dx, dy) * cloudy;
      ground *= 1.0 - 0.55 * shadow * (1.0 - over);
      vec3 white = vec3(0.92) * (max(flat_ * 0.85 + 0.15 * sunny, 0.0) * pow(lit, vec3(0.6)) * 3.3 + 0.07 * smoothstep(-0.15, 0.3, flat_) * vec3(0.6, 0.75, 1.0));
      ground = mix(ground, white, smoothstep(0.03, 0.85, over) * 0.96);
    }
    far = t;
  }
  // The air: from where the eye meets it to the ground or out again.
  float top = 1.0 + 9.0 * TALL;
  float ct = c + 1.0 - top * top;
  float dt = b * b - ct;
  vec3 sky = vec3(0.0), through = vec3(1.0);
  if (dt > 0.0) {
    float root = sqrt(dt);
    float t0 = max(-b - root, 0.0);
    float t1 = disc > 0.0 && b < 0.0 ? t : -b + root;
    if (t1 > t0) {
      const int STEPS = 9;
      float cosine = dot(rd, sun);
      float ray_ = 0.0597 * (1.0 + cosine * cosine);
      float mie = 0.0796 * 0.42 * (1.0 + cosine * cosine) / pow(1.58 - 1.52 * cosine, 1.5) * 1.9;
      float step1 = (t1 - t0) / float(STEPS);
      vec3 depth = vec3(0.0);
      for (int i = 0; i < STEPS; i++) {
        vec3 p = rd * (t0 + (float(i) + 0.5) * step1) - a;
        float s = 2.0 * dot(up, p) + dot(p, p);
        float high = max(s / (sqrt(max(1.0 + s, 0.0)) + 1.0), 0.0);
        float r = exp(-high / TALL) * step1 / TALL;
        float m = exp(-high / LOW) * step1 / LOW;
        depth += (AIR * r + DUST * 1.1 * m) * 0.5;
        sky += exp(-depth) * light(p, high) * (AIR * r * ray_ + DUST * m * mie);
        depth += (AIR * r + DUST * 1.1 * m) * 0.5;
      }
      through = exp(-depth);
      // Near the ground the eye gets used to the blue, and sees through it.
      sky *= mix(10.4, 4.6, low * cover);
    }
  }
  vec3 all = ground * mix(through, sqrt(through), low) * mix(1.0, 1.75, low) * cover + sky;
  float solid = max(cover, 1.0 - through.g);
  // From afar it gathers; near the ground its sky only fades, as the country.
  vec2 g = low > 0.5 ? vec2(seen, 0.0) : gathered((up + rd * min(far, 4.0) - a) * 9.0, seen);
  colour = vec4(all * g.x + vec3(0.5, 0.75, 1.0) * g.y * cover * 0.10, solid * g.x);
  gl_FragDepth = cover > 0.5 && g.x > 0.5 ? deep(t * big * rd.z) : 1.0;
}`;
/** The country of Geneva, 240 km of it, its middle finer: heights and two
 * pictures from above, then two more, from a plane, around the detector. The
 * collider's ring glows through its ground. */
const SIDES = 288;
/** The height over the sea the collider's beams are counted at: the ground
 * over the detector is some ninety metres higher, as in truth. */
const LYING = `
uniform sampler2D heights;
// Metres over the collider: 48 km in the middle, 240 km around.
float height(vec2 p) {
  vec2 a = p / 48000.0, b = p / 240000.0;
  vec4 near = texture(heights, vec2(a.x + 0.5, 0.5 - a.y));
  vec4 wide = texture(heights, vec2(b.x + 0.5, 0.5 - b.y));
  float inside = smoothstep(0.5, 0.42, max(abs(a.x), abs(a.y)));
  return mix(wide.g * 5000.0, near.r * 2000.0, inside) - 380.0;
}`;
const COUNTRY = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 focal, aside;
uniform mat3 turn;
uniform vec3 shift;
uniform float scale, tall;
out vec3 place;
${LYING}
void main() {
  ivec2 g = ivec2(gl_VertexID % ${String(SIDES + 1)}, gl_VertexID / ${String(SIDES + 1)});
  vec2 u = vec2(g) / ${String(SIDES / 2)}.0 - 1.0;
  // More faces in the middle, where the eye comes.
  vec2 p = u * (0.16 + 0.84 * u * u) * 120000.0;
  float h = height(p);
  place = vec3(p.x, h, p.y);
  vec3 q = turn * (vec3(p.x, h * tall - dot(p, p) / 12742000.0, p.y) * scale + shift);
  gl_Position = vec4(q.xy * focal + aside * q.z, q.z - ${String(2 * NEAR)}, q.z);
}`;
/** The land over the detector, as ground.peras cut it: its ground, and what
 * stands on it, which is not made taller as the relief is. At its edge it
 * comes down to the country's. */
const [MIDDLE, FOOT] = [LAND.middle, LAND.foot].map(
  (at) => `vec2(${at.map((v) => v.toFixed(1)).join(", ")})`,
) as [string, string];
const LANDED = `#version 300 es
precision highp float;
precision highp int;
layout(location = 0) in vec4 corner;
uniform vec2 focal, aside;
uniform mat3 turn;
uniform vec3 shift;
uniform float scale, tall, risen;
out vec3 place;
${LYING}
void main() {
  vec2 p = corner.xy, off = abs(p - ${MIDDLE});
  float within = risen * smoothstep(${LAND.half.toFixed(1)}, ${(LAND.half - 160).toFixed(1)}, max(off.x, off.y));
  float h = corner.z - 380.0 + corner.w / max(tall, 0.1);
  if (within < 1.0) h = mix(height(p), h, within);
  place = vec3(p.x, h, p.y);
  vec3 q = turn * (vec3(p.x, h * tall - dot(p, p) / 12742000.0, p.y) * scale + shift);
  gl_Position = vec4(q.xy * focal + aside * q.z, q.z - ${String(2 * NEAR)}, q.z);
}`;
const countryside = (standing: boolean): string => `#version 300 es
precision highp float;
precision highp int;
in vec3 place;
out vec4 colour;
uniform float seen, time, scale, tall, ringed, apart, has;
uniform vec3 sun, eye;
uniform vec3 flown;
uniform sampler2D near, wide_, plane0, plane1, plane2;
${NOISE}
${LYING}
// A square of a picture whose middle is a place, so many metres wide.
vec3 of(sampler2D picture, vec2 off, float wide) {
  return texture(picture, vec2(off.x / wide + 0.5, 0.5 - off.y / wide)).rgb;
}
float in_(vec2 off, float half_, float soft) { return smoothstep(half_, half_ - soft, max(abs(off.x), abs(off.y))); }
void main() {
  vec2 p = place.xz, off = p - ${MIDDLE};
  vec3 own, c, n = vec3(0.0, 1.0, 0.0);
  float water = 0.0;
${
  standing
    ? `  // Seen from a plane, two kilometres of it, then five hundred metres. Under
  // its roofs the land is flat.
  own = mix(of(plane1, off, ${(2 * LAND.half).toFixed(1)}), of(plane2, p - ${FOOT}, 512.0), in_(p - ${FOOT}, 256.0, 52.0) * flown.z);`
    : `  // Its middle is drawn apart, with its roofs and its trees.
  if (apart > 0.5 && in_(off, ${(LAND.half - 16).toFixed(1)}, 0.1) > 0.0) discard;
  float inside = in_(p, 24000.0, 3840.0);
  c = mix(of(wide_, p, 240000.0), of(near, p, 48000.0), inside * has);
  // From a plane, ten kilometres around.
  own = of(plane0, p - vec2(-2200.0, -3000.0), 10240.0);
  if (apart < 0.5) own = mix(own, of(plane1, off, ${(2 * LAND.half).toFixed(1)}), in_(off, ${LAND.half.toFixed(1)}, 80.0) * flown.y);
  float reach = mix(420.0, 110.0, inside);
  float hx = height(p + vec2(reach, 0.0)) - height(p - vec2(reach, 0.0));
  float hz = height(p + vec2(0.0, reach)) - height(p - vec2(0.0, reach));
  n = normalize(vec3(-hx, 2.0 * reach / max(tall, 0.3), -hz));
  water = texture(heights, vec2(p.x / 48000.0 + 0.5, 0.5 - p.y / 48000.0)).b * inside;`
}
  // The satellite's colours are kept while both are seen; from near they are
  // the plane's own.
  own *= mix(vec3(0.52, 0.57, 0.36), (0.40 + 0.62 * own) * vec3(1.02, 1.0, 0.94), smoothstep(9e-5, 5e-4, scale));
  c = ${standing ? "own" : "mix(c, own, in_(p - vec2(-2200.0, -3000.0), 5120.0, 1420.0) * flown.x)"};
  vec3 at = vec3(p.x, place.y * tall, p.y);
  vec3 toEye = normalize(eye - at);
  float day = max(dot(n, sun), 0.0) / max(sun.y, 0.2);
  // The picture has the light of its own hour: only a part is added.
  vec3 lit = c * (0.55 + 0.75 * day) * 2.5;
${
  standing
    ? `  // A wall has the colour of the edge of its roof, and its own side of the Sun.
  vec3 side = normalize(cross(dFdx(at), dFdy(at)));
  side *= sign(dot(side, toEye));
  lit *= mix(1.0, 0.42 + 0.70 * max(dot(side, sun), 0.0), smoothstep(0.80, 0.35, side.y));`
    : ""
}
  if (water > 0.004) {
    // The dark of its depth, the sky it mirrors, the Sun broken by its waves,
    // more of them where the wind passes.
    vec3 up = mix(n, vec3(0.0, 1.0, 0.0), water), h = normalize(sun + toEye);
    float fresnel = 0.02 + 0.98 * pow(1.0 - max(dot(up, toEye), 0.0), 5.0);
    float wind = clouded(vec3(p / vec2(2600.0, 900.0), time * 0.01));
    vec3 lake = vec3(0.012, 0.046, 0.078) * (0.7 + 0.6 * wind) + vec3(0.30, 0.46, 0.72) * fresnel * (1.1 + 0.8 * wind);
    lake += vec3(1.0, 0.86, 0.66) * pow(max(h.y, 0.0), mix(900.0, 160.0, wind)) * 2.2;
    lit = mix(lit, lake, water);
  }
  // The air between, by how much of it the look goes through: a little from
  // straight above, much toward the horizon.
  float far = length(at - eye);
  vec3 heavy = exp(-max(vec3(at.y, 0.5 * (at.y + eye.y), eye.y), 0.0) / 8000.0);
  float air = 1.0 - exp(-1.1e-5 * far * dot(heavy, vec3(1.0, 4.0, 1.0)) / 6.0);
  lit = mix(lit, vec3(0.40, 0.57, 0.88) * 1.1, air);
  // The ring, 26,659 m around, seen through the ground: as one comes down on
  // the detector it goes under the roofs, where it is. Its two beams.
  float metre = fwidth(p.x) + fwidth(p.y);
  vec2 deep = p - toEye.xz * at.y * in_(off, 1000.0, 500.0) / max(toEye.y, 0.2);
  float ring = abs(length(deep) - 4242.9);
  float thin = clamp(metre * 1.2, 2.2, 1e4);
  float line = exp(-ring * ring / (thin * thin)) + 0.16 * exp(-ring / (thin * 7.0));
  float round_ = atan(deep.y, deep.x);
  float beams = pow(0.5 + 0.5 * cos(round_ * 14.0 - time * 2.2), 26.0) + pow(0.5 + 0.5 * cos(round_ * 14.0 + time * 2.2), 26.0);
  lit += line * (vec3(0.55, 0.85, 1.0) * 0.9 + vec3(0.8, 0.95, 1.0) * beams * 1.6) * ringed;
  float edge = smoothstep(120000.0, 48000.0, length(p));
  float cover = edge * seen;
  colour = vec4(lit, 1.0) * cover;
}`;
/** Between the ground and the tunnel, ninety metres of molasse, a rock of old
 * sands in beds that lie almost flat: as the eye would see it go by, had it a
 * lamp. The tunnel shines through what is near it. */
const ROCK = `${DRAWN}
uniform mat3 back;
uniform vec3 eye, from;
void main() {
  vec3 d = back * normalize(ray), all = vec3(0.0);
  float left = 1.0;
  for (int i = 0; i < 4; i++) {
    float far = 3.0 * pow(2.1, float(i));
    vec3 p = eye + d * far, q = p / far;
    // Beds a few metres thick, some of them harder; the sand in each.
    float lies = p.y * 0.42 + 0.9 * noise(p * 0.035) + 0.10 * noise(q * 9.0);
    float bed = noise(vec3(7.0, floor(lies), 3.0)), edge = smoothstep(0.0, 0.10, abs(fract(lies) - 0.5));
    float sand = 0.5 * noise(q * vec3(3.0, 7.0, 3.0)) + 0.3 * noise(q * vec3(9.0, 24.0, 9.0)) + 0.2 * noise(q * vec3(31.0, 60.0, 31.0));
    float solid = smoothstep(0.34, 0.62, 0.40 * bed + 0.62 * sand) * 0.60;
    vec3 c = mix(vec3(0.085, 0.068, 0.050), vec3(0.215, 0.185, 0.140), bed) * (0.30 + 1.4 * sand) * (0.55 + 0.45 * edge);
    vec3 off = p - from;
    all += left * solid * c * (0.40 + 1.8 * exp(-length(off.yz) / 26.0));
    left *= 1.0 - solid;
  }
  colour = vec4(all, 1.0) * seen;
  gl_FragDepth = 1.0;
}`;
/** The Milky Way's own light between its stars: a picture of its disc, in
 * several sheets, thick in the middle, thin at the edge. */
const PLATE = `#version 300 es
precision highp float;
uniform vec2 focal, aside;
uniform mat3 way;
uniform vec3 at;
uniform float level;
out vec2 uv;
out float deep;
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) - 0.5;
  uv = vec2(c.x + 0.5, 0.5 - c.y);
  vec3 q = way * vec3(c.x, level, c.y) + at;
  deep = q.z;
  gl_Position = vec4(q.xy * focal + aside * q.z, q.z - ${String(2 * NEAR)}, q.z);
}`;
const PLATED = `#version 300 es
precision highp float;
in vec2 uv;
in float deep;
out vec4 colour;
uniform sampler2D disc;
uniform float seen, level, share;
void main() {
  vec2 d = uv - 0.5;
  float r = length(d);
  vec3 c = texture(disc, uv).rgb;
  // The bulge is 0.06 of the disc high, the arms 0.008.
  float tall = 0.007 + 0.045 * exp(-r * r / 0.0042);
  float here = exp(-level * level / (tall * tall));
  float edge = smoothstep(0.5, 0.40, r);
  // The dark of its dust as well as its light.
  c = pow(c, vec3(1.4)) * 2.3;
  colour = vec4(c * here * edge * seen * share * smoothstep(${String(NEAR)}, 0.12, deep), 0.0);
}`;

export interface Ball {
  /** The name of its picture. */
  face: string;
  centre: Vec3;
  r: number;
  /** From before the eye to its own frame, its north along y. */
  back: Mat3;
  gas: number;
  ringed: boolean;
  plain: Vec3;
}
export interface Globe {
  seen: number;
  /** The point of the ground looked at, and the ways around it. */
  at: Vec3;
  up: Vec3;
  east: Vec3;
  north: Vec3;
  sun: Vec3;
  big: number;
  cloudy: number;
  /** How near the ground the eye is, from 0 to 1. */
  low: number;
}
export interface Country {
  seen: number;
  turn: Mat3;
  shift: Vec3;
  scale: number;
  tall: number;
  ringed: number;
  /** In the frame of the ground. */
  sun: Vec3;
  eye: Vec3;
}
export interface Solids {
  sky(view: View, seen: number, turn: Mat3, back: Mat3, time: number): void;
  sun(view: View, seen: number, centre: Vec3, r: number, back: Mat3, time: number): void;
  ball(view: View, seen: number, ball: Ball, sun: Vec3): void;
  globe(view: View, globe: Globe, time: number): void;
  country(view: View, country: Country, time: number): void;
  /** The rock between the ground and the tunnel: from before the eye to its
   * own frame, where the eye is in it, and a place of the tunnel. */
  rock(view: View, seen: number, back: Mat3, eye: Vec3, from: Vec3): void;
  /** The land over the detector: four numbers a corner, three corners a face,
   * as ground.peras cuts it. */
  land(corners: Float32Array<ArrayBuffer>, faces: Uint32Array<ArrayBuffer>): void;
  machine: Machines;
  /** The person on her quay, and the camera that closes on her hand. */
  shore: Shore;
  plate(view: View, seen: number, way: Mat3, at: Vec3): void;
  /** The ways of light around a hole, from bend.peras: `wide` columns. */
  bent(data: Float32Array, wide: number): void;
  /** A black hole of radius `rs`, its axis along the y of its frame. */
  /** `fed` is how much its disc shines of a star it has taken. */
  hole(
    view: View,
    seen: number,
    centre: Vec3,
    rs: number,
    back: Mat3,
    time: number,
    fed: number,
  ): void;
  jets(view: View, seen: number, way: Mat3, at: Vec3): void;
  /** The ball of the first light. */
  first(view: View, seen: number, centre: Vec3, r: number, back: Mat3): void;
  /** The stars, six bytes each: where, how bright, how warm. */
  stars(data: Uint8Array): void;
  /** Where the galaxies are, five numbers each. */
  settle(data: Float32Array): void;
  galaxies(view: View, seen: number, way: Mat3, from: Vec3, shell: number): void;
}

/** The place of Geneva's ring: longitude and latitude, in turns of a circle
 * of 2π. */
export const HOME: [number, number] = [(6.066 * Math.PI) / 180, (46.2725 * Math.PI) / 180];
export const EARTH = 6.371e6;
/** What an eye sees of a body from 1,000 to 40,000 kelvins, step by step. */
const HEAT = Float32Array.from(
  Array.from({ length: 24 }, (_, i) => glow(1000 * 40 ** (i / 23))).flat(),
);

export function solids(gl: WebGL2RenderingContext, pictures: Pictures): Solids {
  const make = programs(gl);
  let ways: WebGLTexture | null = null;
  // Built when first seen: a page that opens on the strings waits for none.
  const made = new Map<string, Program>();
  const program = (name: string, vertex: string, fragment: string): Program => {
    let p = made.get(name);
    if (p === undefined) {
      p = make(vertex, fragment);
      made.set(name, p);
    }
    p.use();
    return p;
  };
  const none = gl.createVertexArray();
  const numbers = (p: Program, given: Record<string, number>): void => {
    for (const [name, v] of Object.entries(given)) gl.uniform1f(p(name), v);
  };
  const threes = (p: Program, given: Record<string, Vec3>): void => {
    for (const [name, v] of Object.entries(given)) gl.uniform3fv(p(name), v);
  };
  const photos = (p: Program, given: Record<string, string>): void => {
    for (const [i, [name, picture]] of Object.entries(given).entries()) {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, pictures.get(picture));
      gl.uniform1i(p(name), i);
    }
  };
  const seenBy = (p: Program, view: View): void => {
    gl.uniform2fv(p("focal"), view.focal);
    gl.uniform2fv(p("aside"), view.aside);
  };
  /** Over what is there, its own cover first in its colour. */
  const over = (): void => {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  };
  const square = (): void => {
    gl.bindVertexArray(none);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  let sky: { array: WebGLVertexArrayObject; count: number } | null = null;
  let grid: { array: WebGLVertexArrayObject; count: number } | null = null;
  let people: { array: WebGLVertexArrayObject; count: number } | null = null;
  let land: { array: WebGLVertexArrayObject; count: number } | null = null;
  return {
    settle(data) {
      const array = gl.createVertexArray();
      gl.bindVertexArray(array);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      for (const [place, size, from] of [
        [0, 3, 0],
        [1, 2, 12],
      ] as const) {
        gl.enableVertexAttribArray(place);
        gl.vertexAttribPointer(place, size, gl.FLOAT, false, 20, from);
        gl.vertexAttribDivisor(place, 1);
      }
      gl.bindVertexArray(null);
      people = { array, count: data.length / 5 };
    },
    galaxies(view, seen, way, from, shell) {
      const photo = pictures.here("galaxies");
      if (people === null || photo === 0) return;
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      const p = program("galaxies", GALAXIES, GALAXY);
      seenBy(p, view);
      gl.uniformMatrix3fv(p("way"), false, way);
      threes(p, { from });
      numbers(p, { seen: seen * photo, shell });
      photos(p, { atlas: "galaxies" });
      gl.bindVertexArray(people.array);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, people.count);
    },
    stars(data) {
      const array = gl.createVertexArray();
      gl.bindVertexArray(array);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.UNSIGNED_SHORT, true, 6, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 2, gl.UNSIGNED_BYTE, true, 6, 4);
      gl.bindVertexArray(null);
      sky = { array, count: data.length / 6 };
    },
    sky(view, seen, turn, back, time) {
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      const photo = pictures.here("sky");
      if (photo > 0) {
        const p = program("sky", WINDOW, SKY);
        seenBy(p, view);
        gl.uniform3f(p("centre"), 0, 0, 1);
        numbers(p, { reach: 9, seen: seen * photo, time });
        gl.uniformMatrix3fv(p("back"), false, back);
        photos(p, { sky: "sky" });
        square();
      }
      if (sky === null) return;
      const s = program("stars", STARS, STAR);
      seenBy(s, view);
      numbers(s, { seen, time, narrow: Math.min(view.width, view.height) });
      gl.uniformMatrix3fv(s("turn"), false, turn);
      gl.bindVertexArray(sky.array);
      gl.drawArrays(gl.POINTS, 0, sky.count);
    },
    sun(view, seen, centre, r, back, time) {
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      over();
      const p = program("sun", WINDOW, SUN);
      seenBy(p, view);
      threes(p, { centre });
      numbers(p, { reach: 5 * r, r, seen, time, photo: pictures.here("sun") });
      gl.uniformMatrix3fv(p("back"), false, back);
      photos(p, { face: "sun" });
      square();
    },
    ball(view, seen, ball, sun) {
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      over();
      const p = program("ball", WINDOW, BALL);
      seenBy(p, view);
      threes(p, { centre: ball.centre, sun, plain: ball.plain });
      numbers(p, {
        reach: ball.r * (ball.ringed ? 2.45 : 1.12),
        r: ball.r,
        seen,
        time: 0,
        gas: ball.gas,
        ringed: ball.ringed ? 1 : 0,
        photo: pictures.here(ball.face),
      });
      gl.uniformMatrix3fv(p("back"), false, ball.back);
      photos(p, { face: ball.face });
      square();
    },
    globe(view, g, time) {
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      over();
      const p = program("globe", WINDOW, GLOBE);
      seenBy(p, view);
      const { at, up, east, north, sun, big, cloudy } = g;
      threes(p, {
        at,
        up,
        east,
        north,
        sun,
        centre: [at[0] - up[0] * big, at[1] - up[1] * big, at[2] - up[2] * big],
      });
      numbers(p, {
        reach: big * 1.03,
        big,
        seen: g.seen,
        time,
        cloudy: cloudy * pictures.here("earth-clouds"),
        low: g.low,
        photo: pictures.here("earth-day"),
        lamps: pictures.here("earth-night"),
        relief: 3.2 * pictures.here("earth-shape"),
      });
      gl.uniform2fv(p("home"), HOME);
      gl.uniform2f(p("half_"), 0.3, 0.063);
      gl.uniform2f(p("has"), pictures.here("europe"), pictures.here("alps"));
      photos(p, {
        day: "earth-day",
        night: "earth-night",
        shape: "earth-shape",
        cloud: "earth-clouds",
        near0: "europe",
        near1: "alps",
      });
      square();
    },
    country(view, c, time) {
      if (pictures.here("geneva-shape") === 0) return;
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      over();
      if (grid === null) {
        const array = gl.createVertexArray();
        const wide = SIDES + 1;
        const index = new Uint32Array(6 * SIDES * SIDES);
        for (let j = 0, k = 0; j < SIDES; j++)
          for (let i = 0; i < SIDES; i++, k += 6) {
            const a = i + j * wide;
            index.set([a, a + 1, a + wide, a + wide, a + 1, a + wide + 1], k);
          }
        gl.bindVertexArray(array);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
        grid = { array, count: index.length };
      }
      const rise = pictures.here("geneva-shape");
      const seen = c.seen * rise * pictures.here("geneva-wide");
      // The land with its roofs, which come up with its photograph as one comes
      // near: from farther than nine kilometres nobody could tell them.
      const close = Math.max(0, Math.min(1, (c.scale * 9000 - 1) / 0.6));
      const risen = land === null || c.tall * rise < 1.4 ? 0 : close * pictures.here("cern-near");
      const shown = (vertex: string, count: number, standing: boolean): void => {
        const p = program(standing ? "land" : "country", vertex, countryside(standing));
        seenBy(p, view);
        gl.uniformMatrix3fv(p("turn"), false, c.turn);
        threes(p, {
          ...{ shift: c.shift, sun: c.sun, eye: c.eye },
          flown: ["cern-wide", "cern-near", "cern-foot"].map((n) => pictures.here(n)) as Vec3,
        });
        numbers(p, {
          ...{ scale: c.scale, tall: c.tall * rise, seen, ringed: c.ringed, time },
          ...{ has: pictures.here("geneva"), risen },
          apart: risen > 0 ? 1 : 0,
        });
        photos(p, {
          ...{ heights: "geneva-shape", near: "geneva", wide_: "geneva-wide" },
          ...{ plane0: "cern-wide", plane1: "cern-near", plane2: "cern-foot" },
        });
        gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
      };
      const { array, count } = grid;
      const whole = (): void => {
        if (risen > 0 && land !== null) {
          gl.bindVertexArray(land.array);
          shown(LANDED, land.count, true);
        }
        gl.bindVertexArray(array);
        shown(COUNTRY, count, false);
      };
      if (c.seen < 1) {
        // Half gone, it must not show a mountain through another.
        gl.colorMask(false, false, false, false);
        whole();
        gl.colorMask(true, true, true, true);
      }
      whole();
      gl.activeTexture(gl.TEXTURE0);
    },
    rock(view, seen, back, eye, from) {
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      over();
      const p = program("rock", WINDOW, ROCK);
      seenBy(p, view);
      threes(p, { centre: [0, 0, 1], eye, from });
      numbers(p, { reach: 9, seen, time: 0 });
      gl.uniformMatrix3fv(p("back"), false, back);
      square();
    },
    land(corners, faces) {
      const array = gl.createVertexArray();
      gl.bindVertexArray(array);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, corners, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, faces, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      land = { array, count: faces.length };
    },
    machine: machines(gl, make, pictures, NOISE, 2 * NEAR),
    shore: shores(gl, pictures),
    bent(data, wide) {
      ways = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, ways);
      const high = data.length / 2 / wide;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, wide, high, 0, gl.RG, gl.FLOAT, data);
      for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
        gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
      for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
        gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
    },
    hole(view, seen, centre, rs, back, time, fed) {
      if (ways === null) return;
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      over();
      const p = program("hole", WINDOW, HOLE);
      seenBy(p, view);
      threes(p, { centre });
      numbers(p, { reach: 26 * rs, rs, seen, time, fed });
      gl.uniformMatrix3fv(p("back"), false, back);
      gl.uniform3fv(p("heat"), HEAT);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, ways);
      gl.uniform1i(p("ways"), 0);
      square();
    },
    first(view, seen, centre, r, back) {
      const photo = pictures.here("planck-shape");
      if (photo === 0) return;
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      over();
      const p = program("first", WINDOW, FIRST);
      seenBy(p, view);
      threes(p, { centre });
      numbers(p, { reach: r * 1.03, r, seen: seen * photo, time: 0 });
      gl.uniformMatrix3fv(p("back"), false, back);
      photos(p, { map: "planck-shape" });
      square();
    },
    jets(view, seen, way, at) {
      const photo = pictures.here("hercules");
      if (photo * seen <= 0.002) return;
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      const p = program("jets", SHEAF, SHEAVES);
      seenBy(p, view);
      gl.uniformMatrix3fv(p("way"), false, way);
      threes(p, { at });
      photos(p, { disc: "hercules" });
      const sheets = 7;
      for (let i = 0; i < sheets; i++) {
        numbers(p, { level: (i / sheets) * Math.PI, seen: seen * photo, share: 2.4 / sheets });
        square();
      }
    },
    plate(view, seen, way, at) {
      const photo = pictures.here("milkyway");
      if (photo * seen <= 0.002) return;
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      const p = program("plate", PLATE, PLATED);
      seenBy(p, view);
      gl.uniformMatrix3fv(p("way"), false, way);
      threes(p, { at });
      photos(p, { disc: "milkyway" });
      const sheets = 9;
      for (let i = 0; i < sheets; i++) {
        const u = (i / (sheets - 1)) * 2 - 1;
        numbers(p, {
          level: u * Math.abs(u) * 0.062,
          seen: seen * photo,
          share: 2.6 / sheets,
        });
        square();
      }
    },
  };
}

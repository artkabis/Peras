import { COUNT, N } from "./cosmos.ts";
import { tr } from "./lang.ts";
import type { Mat3, Vec3 } from "./space.ts";

// The picture: points of light added to one another at half precision, over
// the solids of the scene, their halo, then the tones an eye would keep.
// WebGL 2, for a phone too.
//
// The points are one matter, the same from the first instant to the Higgs
// field: each of them is told where it is in two shapes, and flows from one
// to the other. A shape is a state of the universe, a layer of a texture; or
// a thing of today, a layer of another; or the strings. A point of the
// universe may be read at a time of its own: that is what draws the light
// cone, where what is far is seen as it was.
//
// That is a point's place; the point itself has a speed. A finger parts the
// matter, the fluid of flow.ts carries it, and it comes back to its place,
// trembling: one pass moves every point once a frame, by transform feedback,
// and all the others only read where they are.

/** Layers of the texture: the mesh, then each state computed. */
export const LAYERS = 22;
/** Places along the cone where its times and colours are given. */
export const MARKS = 33;
const SIDE = Math.sqrt(COUNT);
/** Points of a small shape, kept for the cone. */
export const SMALL = 8192;
/** Shapes held at once: the one seen, its neighbours, and one on its way. */
const SLOTS = 6;
/** The gas is drawn on a picture so many times smaller, by about so many
 * points: each covers a hundred of its pixels. */
const MISTY = 3;
const MIST = 32768;
/** Where nothing is nearer: the depth of a point `z` away is 1 - NEAR / z. */
export const NEAR = 0.015;

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp usampler2DArray;
uniform vec2 focal, aside;
uniform float focus, size, soft, blur, mist, near, close;
out vec3 tint;
// Mixes the bits of a number (O'Neill's PCG): the same at every frame.
float hash(uint n, uint k) {
  uint h = n * 747796405u + k * 2891336453u;
  h = ((h >> ((h >> 28u) + 4u)) ^ h) * 277803737u;
  return float((h >> 22u) ^ h) * 2.3283064e-10;
}
// Few bright ones among many faint.
float few(float h) { return h * h * h * h; }
vec4 placed(vec3 q, float over) {
  return q.z < ${String(NEAR)}
    ? vec4(2.0, 2.0, 2.0, 1.0)
    : vec4(q.xy * focal + aside * q.z, q.z - ${String(2 * NEAR)} * over, q.z);
}
void show(vec3 q, float grow, float over) {
  // Out of focus, a point spreads as through a lens, the light its own.
  float lens = blur * abs(1.0 - focus / max(q.z, 0.04));
  float wide = sqrt(grow * grow + lens * lens);
  // The gas between the points: each spread wide and faint, as the kernels
  // of the simulations of gas are, on a coarser picture; the wider, the
  // closer one comes, or the points would part and the gas with them.
  if (mist > 0.0) wide = mist * (1.0 + 0.4 / max(q.z, 0.2)) * near;
  // A point smaller than a pixel keeps its light, not its size, and is never
  // a pixel: always a soft grain, wherever it falls between them.
  float drawn = clamp(wide, 2.7, soft);
  tint *= min(1.0, (grow * grow) / (drawn * drawn)) * mix(2.25, 1.6, smoothstep(3.0, 9.0, drawn)) * smoothstep(${String(NEAR)}, 0.09, q.z);
  gl_PointSize = drawn;
  gl_Position = dot(tint, tint) < 1e-9 ? vec4(2.0, 2.0, 2.0, 1.0) : placed(q, over);
}
`;
/** Where each point of the matter is to be, whatever its shape. */
const MATTER = `${HEAD}
uniform usampler2DArray states, forms;
uniform highp sampler2D strings;
// The star that a black hole tears: where each slice of it is, a row for each
// moment (tear.peras), how the hole's frame is seen, and the moment.
uniform highp sampler2DArray fall;
uniform mat3 starred;
uniform float fallen;
// How many points in all, a power of 2, and which are drawn: one of so many.
// Points of neighbouring numbers are neighbours in every shape.
uniform uint total, each;
uniform int kindA, kindB, side;
uniform float morph, open, time;
// The universe in its box.
uniform float layer, reach, lit, gas, contrast, lattice, cold, fog;
uniform vec3 target, heat, webAt;
uniform mat3 web;
// Two shapes.
uniform mat3 way[2];
uniform vec3 from[2], palette[10];
// Where a shape is: its layer, or its first point among the small ones.
uniform int slot[2], little[2], play[2];
uniform float shine[2], over[2], beat[2];
// The strings.
uniform mat3 knot;
uniform vec3 knotAt;
uniform float fresh, grown;
// The cone.
uniform mat3 cone;
uniform vec3 coneAt, held;
uniform float coneLit, wide;
uniform float past[${String(MARKS)}], shining[${String(MARKS)}];
uniform vec3 tone[${String(MARKS)}];

// What a point is: its place, its light, its size, how far it is seen through
// what is before it, and how thick the gas it stands for.
struct Look { vec3 at; vec3 tint; float grow; float over; float thick; };

vec4 read(uint i, int l) {
  return vec4(texelFetch(states, ivec3(int(i) % ${String(SIDE)}, int(i) / ${String(SIDE)}, l), 0)) / 65536.0;
}
uint third(uint v) {
  return (v & 1u) | (v >> 2 & 2u) | (v >> 4 & 4u) | (v >> 6 & 8u) | (v >> 8 & 16u) | (v >> 10 & 32u);
}
// Matter in the dark: blue of thin gas, the embers of the filaments, then the
// gold and the white of old stars where it is dense.
vec3 star(float dense) {
  vec3 c = mix(vec3(0.07, 0.17, 0.36), vec3(0.60, 0.27, 0.22), smoothstep(0.6, 6.0, dense));
  c = mix(c, vec3(1.0, 0.72, 0.42), smoothstep(4.0, 40.0, dense));
  return mix(c, vec3(1.0, 0.95, 0.88), smoothstep(40.0, 260.0, dense));
}
// A mass of the universe, or a place between it and its neighbour on the
// first mesh: matter is a sheet that folds, and its folds are the filaments.
Look universe(uint id, bool coned) {
  uint many = total / ${String(COUNT)}u;
  uint cell = id / many;
  uint x = third(cell), y = third(cell >> 1), z = third(cell >> 2);
  uint self = x + ${String(N)}u * (y + ${String(N)}u * z);
  uint kin = id % many;
  float f = 0.0;
  uint other = self;
  if (kin > 0u) {
    f = hash(id, 5u);
    if (kin % 3u == 1u) x = (x + 1u) % ${String(N)}u;
    else if (kin % 3u == 2u) y = (y + 1u) % ${String(N)}u;
    else z = (z + 1u) % ${String(N)}u;
    other = x + ${String(N)}u * (y + ${String(N)}u * z);
  }
  vec4 mesh = read(self, 0);
  float ripple = mesh.w * 65536.0 / 257.0 / 128.0 - 1.0;
  // How far along the cone, 0 at the reader, 1 at the first instant.
  float h = mesh.x;
  float l = layer;
  int mark = min(int(h * ${String(MARKS - 1)}.0), ${String(MARKS - 2)});
  float part = h * ${String(MARKS - 1)}.0 - float(mark);
  if (coned) l = mix(past[mark], past[mark + 1], part);
  int l0 = min(int(l), ${String(LAYERS - 2)});
  float g = l - float(l0);
  vec4 a = read(self, l0), b = read(self, l0 + 1);
  // The box goes round: the shorter way between two states, and to the eye.
  vec3 to = b.xyz - a.xyz;
  vec3 p = a.xyz + (to - round(to)) * g;
  float da = l0 == 0 ? 1.0 : exp2((a.w * 65536.0 - 16384.0) / 4096.0);
  float dense = mix(da, exp2((b.w * 65536.0 - 16384.0) / 4096.0), g);
  if (kin > 0u) {
    vec4 c = read(other, l0), d = read(other, l0 + 1);
    vec3 on = d.xyz - c.xyz;
    vec3 there = c.xyz + (on - round(on)) * g - p;
    p += (there - round(there)) * f;
    float dc = l0 == 0 ? 1.0 : exp2((c.w * 65536.0 - 16384.0) / 4096.0);
    dense = exp2(mix(log2(dense), log2(mix(dc, exp2((d.w * 65536.0 - 16384.0) / 4096.0), g)), f));
  }
  // What counts as dense is so for its time: the web is read from its
  // beginnings, when its threads were ten times the emptiness and no more.
  dense = pow(dense, mix(2.1, 1.0, smoothstep(2.0, 15.0, l)));
  // The mesh the points start on is no thing of the sky: each is drawn a
  // little beside its place while they are still in rows.
  float rows = coned ? 1.0 - smoothstep(1.0, 10.0, l) : lattice;
  p += (vec3(hash(id, 1u), hash(id, 2u), hash(id, 3u)) - 0.5) * rows / ${String(N)}.0;

  float rich = smoothstep(1.0, 90.0, dense);
  float one = hash(id, 4u);
  float shine = 0.05 + 0.10 * dense / (1.0 + 0.035 * dense) + 1.2 * rich * few(one);
  // A view through the whole cloud evens its ripples: only peaks show them.
  float k = coned ? 3.4 : contrast;
  float peak = exp(k * ripple - k * k * 0.055);
  Look look;
  look.over = 1.0;
  look.thick = 4.0;
  look.grow = 1.0 + 1.4 * rich * one;
  if (coned) {
    float along = h + (p.x - mesh.x) - round(p.x - mesh.x);
    vec2 across = p.yz - target.yz;
    across -= round(across);
    float r = length(across);
    vec3 at = vec3(-along, across * 2.0 * along * wide);
    vec3 fog = mix(tone[mark], tone[mark + 1], part) * peak;
    float stars = mix(shining[mark], shining[mark + 1], part);
    // Near the reader the cone is narrow: as many points in less room.
    look.tint = (star(dense) * shine * stars + fog) * coneLit * (1.0 - smoothstep(0.47, 0.5, r)) * min(1.0, along * along * 14.0);
    look.at = cone * (at - held) + coneAt;
    look.grow *= 0.8;
  } else {
    p -= target;
    p -= round(p);
    // The box has no edge to be seen: it fades before its sides.
    // Around a cluster, blue: the colour astronomers give to the matter that
    // is not seen, and that only its weight tells.
    vec3 c = star(dense);
    c = mix(c, vec3(0.20, 0.34, 1.0) * dot(c, vec3(0.45)), cold);
    vec3 stars = c * shine * lit, hot = heat * peak * gas;
    look.tint = (stars + hot) * (1.0 - smoothstep(reach * 0.72, reach, length(p)));
    float much = dot(stars, vec3(1.0));
    look.thick = mix(2.4, 4.0, much / max(much + dot(hot, vec3(1.0)), 1e-9));
    look.at = web * p + webAt;
    // While light cannot travel, only what is near is seen.
    look.tint *= exp(-fog * max(look.at.z, 0.0));
  }
  return look;
}
// The strings: each point beside a place of one of the loops.
Look loops(uint id) {
  ivec2 many = textureSize(strings, 0);
  int i = int(float(id) / float(total) * float(many.x * many.y));
  uint which = uint(i / many.x);
  vec3 at = texelFetch(strings, ivec2(i % many.x, i / many.x), 0).xyz;
  vec3 middle = vec3(hash(which, 11u), hash(which, 12u), hash(which, 13u)) - 0.5;
  float own = 0.025 + 0.05 * hash(which, 14u);
  float far = few(hash(id, 6u));
  vec3 off = vec3(hash(id, 1u), hash(id, 2u), hash(id, 3u)) - 0.5;
  Look look;
  look.over = 1.0;
  look.thick = 1.0;
  look.grow = 0.9;
  look.at = knot * ((middle * 1.3 + at * own + off * (0.004 + 0.05 * far)) * grown) + knotAt;
  vec3 warm = mix(vec3(1.0, 0.45, 0.22), vec3(0.45, 0.75, 1.0), hash(which, 15u));
  look.tint = mix(warm, vec3(1.0), 0.12) * fresh * 0.03 / (0.5 + max(look.at.z, 0.0));
  return look;
}
// Where a hole at c, its radius rs, shows what is behind it, at q: pushed out
// of the shadow, or, for light that comes by its other side, in the ring around
// it (the lens equation). And how much larger, so brighter, it looks.
vec3 lensed(vec3 q, vec3 c, float rs, bool other, out float much) {
  much = 1.0;
  if (q.z <= c.z) return q;
  vec2 off = q.xy * c.z / q.z - c.xy;
  float b = max(length(off), 1e-6);
  float bent = 8.0 * rs * (q.z - c.z) * c.z / q.z;
  float to = 0.5 * (other ? b - sqrt(b * b + bent) : b + sqrt(b * b + bent));
  float ring = 0.0625 * bent * bent, far = to * to * to * to;
  much = min(far / max(abs(far - ring), 1e-12), 5.0) * smoothstep(2.45, 2.75, abs(to) / rs);
  q.xy = (c.xy + off / b * to) * q.z / c.z;
  return q;
}
// A point of the star, o its place in the ball it was: the ball is drawn out
// into the thread, each point with its slice.
Look torn(int w, uint id, vec3 o, float one, float other) {
  Look look;
  look.over = 7.0;
  look.thick = 1.7;
  look.tint = vec3(0.0);
  look.at = from[w];
  look.grow = (0.8 + 0.7 * one * one) * close;
  if (fallen < 0.0) return look;
  vec2 size = vec2(textureSize(fall, 0).xy);
  vec2 at = (vec2(0.5 - 0.5 * o.x, fallen) * (size - 1.0) + 0.5) / size;
  vec4 a = textureLod(fall, vec3(at, 0.0), 0.0);
  vec4 b = textureLod(fall, vec3(at, 1.0), 0.0);
  vec4 c = textureLod(fall, vec3(at, 2.0), 0.0);
  vec3 p = a.xyz + b.xyz * o.y + c.xyz * o.z;
  float r = length(p);
  // Some of the gas has left the thread, and floats around it.
  if (other < 0.4) {
    vec3 h = vec3(hash(id, 1u), hash(id, 2u), hash(id, 3u)) + vec3(hash(id, 31u), hash(id, 32u), hash(id, 33u)) - 1.0;
    p += h * b.w * 0.11 * r * (0.4 + other);
  }
  vec3 q = starred * p + from[w];
  vec3 toEye = -normalize(q);
  // Whole, only its face is seen, where great cells of hot gas rise.
  vec3 middle = textureLod(fall, vec3(0.5, at.y, 0.0), 0.0).xyz;
  float front = dot(normalize(starred * (p - middle)), toEye);
  vec3 g = o / max(length(o), 1e-4);
  float cells = 0.5 + 0.5 * sin(g.x * 9.0 + 2.0 * sin(g.y * 5.0 + time * 0.5)) * sin(g.y * 8.0 - time * 0.4 + 2.0 * sin(g.z * 6.0));
  float face = 11.0 * smoothstep(0.70, 0.90, length(o)) * smoothstep(-0.02, 0.25, front) * (0.35 + 0.65 * front) * (0.8 + 0.7 * cells);
  vec3 giant = mix(vec3(1.0, 0.30, 0.07), vec3(1.0, 0.66, 0.30), (0.4 + 0.6 * cells) * max(front, 0.0));
  // Torn, it glows as it is pressed and rubbed: near the hole white, far a
  // dull red; in knots along its way.
  float knots = 0.5 + 0.5 * sin(o.x * 23.0 + o.y * 2.0) * sin(o.x * 61.0 + 1.7);
  float thread = (0.6 + 3.0 * few(one)) * (0.4 + 1.2 * knots) * (1.6 + 0.16 * r);
  float heat = pow(8.5 / max(r, 1.0), 1.5);
  vec3 gas_ = mix(vec3(0.60, 0.11, 0.035), vec3(1.0, 0.46, 0.15), smoothstep(0.10, 0.50, heat));
  gas_ = mix(gas_, vec3(1.0, 0.76, 0.44), smoothstep(0.45, 1.0, heat));
  gas_ = mix(gas_, vec3(0.86, 0.92, 1.0), smoothstep(1.02, 1.5, heat));
  // What comes toward the eye is brighter (Doppler).
  vec3 then = textureLod(fall, vec3(at.x, at.y + 2.0 / size.y, 0.0), 0.0).xyz;
  vec3 going = starred * (then - a.xyz);
  float fast = dot(going, toEye) / max(length(going), 1e-6) * sqrt(1.0 / max(r, 2.0));
  float bright = mix(face, thread * pow(1.0 / (1.0 - 0.8 * fast), 3.0), b.w) * a.w;
  // The disc hides what is behind it: where the way to the eye goes through.
  mat3 out_ = transpose(way[w]) / 120.0;
  float rs = beat[w];
  vec3 eye = -(out_ * from[w]) / (rs * rs), here = out_ * (q - from[w]) / (rs * rs);
  float cut = eye.y / (eye.y - here.y);
  if (cut > 0.0 && cut < 1.0) {
    float d = length(mix(eye, here, cut).xz);
    bright *= 1.0 - 0.72 * smoothstep(2.95, 3.35, d) * smoothstep(15.0, 9.0, d);
  }
  float much;
  look.at = lensed(q, from[w], rs, one > 0.86, much);
  look.thick = 1.7 * mix(24.0, 34.0, b.w);
  look.tint = mix(giant, gas_, b.w) * shine[w] * bright * much;
  return look;
}
// A thing of today, which moves as such a thing does.
Look thing(int w, uint id) {
  bool thin = little[w] >= 0;
  uint kin = max(total / ${String(SMALL)}u, 1u);
  uint i = thin ? uint(little[w]) + id / kin : id;
  vec4 raw = vec4(texelFetch(forms, ivec3(int(i) % side, int(i) / side, slot[w]), 0)) / 65536.0;
  vec3 p = raw.xyz - 0.5;
  // Eight thousand points stand for all until the whole shape has come.
  if (thin && id % kin > 0u) p += (vec3(hash(id, 1u), hash(id, 2u), hash(id, 3u)) + vec3(hash(id, 31u), hash(id, 32u), hash(id, 33u)) - 1.0) * 0.012;
  float v = raw.w * 4.0;
  int stop = min(int(v), 3);
  vec3 c = mix(palette[w * 5 + stop], palette[w * 5 + stop + 1], v - float(stop));
  float one = hash(id, 7u);
  float other = hash(id, 8u);
  Look look;
  // Brought closer it is larger, and so are its points: their light too fills
  // more of the picture.
  look.grow = (1.0 + 0.9 * one * one) * close;
  look.over = over[w];
  float bright = 0.55 + 2.6 * few(one);
  float even = bright;
  // The black hole's: a star in a corner of its box.
  if ((play[w] == 10 || play[w] == 14) && min(raw.x, min(raw.y, raw.z)) > 0.75) return torn(w, id, (p - 0.375) / 0.12, one, other);
  vec3 rest = p;
  // On its way from one shape to another the matter keeps an even light.
  float still = morph <= 0.0 ? 0.0 : w == 0 ? smoothstep(0.0, 0.30, morph) : 1.0 - smoothstep(0.70, 1.0, morph);
  int as = play[w];
  if (as == 1) {
    // Turning around the Sun, the nearer the faster (Kepler).
    float r = max(length(p.xz), 0.02);
    if (raw.w > 0.35 && raw.w < 0.7 || raw.w < 0.2) {
      float t = time * 0.0011 / (r * sqrt(r));
      p.xz = mat2(cos(t), sin(t), -sin(t), cos(t)) * p.xz;
    }
  } else if (as == 2) {
    float r = length(p) * 16.0;
    if (raw.w > 0.97) {
      // The satellites go round, the low ones in an hour and a half.
      float t = time * (r > 3.0 ? 0.01 : 0.06);
      p.xz = mat2(cos(t), sin(t), -sin(t), cos(t)) * p.xz;
      bright = 1.0;
    } else if (raw.w > 0.45) {
      float around = atan(p.z, p.x);
      bright *= 0.35 + 1.4 * pow(0.5 + 0.5 * sin(around * 7.0 + time * 0.5 + 2.0 * sin(around * 3.0 - time * 0.21)), 2.0);
    } else if (raw.w < 0.02) {
      // The wind's particles, down the lines from one pole to the other.
      float line = atan(p.y, length(p.xz));
      bright *= 0.4 + 2.2 * pow(0.5 + 0.5 * sin(line * 9.0 - time * 1.3 + floor(r) * 2.0), 10.0);
    }
  } else if (as == 3) {
    // Two beams that turn against each other.
    float round = atan(p.z, p.x);
    if (raw.w > 0.45) {
      float both = pow(0.5 + 0.5 * cos(round * 14.0 - time * 2.2), 26.0) + pow(0.5 + 0.5 * cos(round * 14.0 + time * 2.2), 26.0);
      bright *= 0.42 + 2.6 * both;
    } else if (raw.w < 0.05) p.xz += 0.004 * vec2(sin(time * 0.13 + one * 6.0), cos(time * 0.11 + other * 6.0));
  } else if (as == 4) {
    if (raw.w < 0.3 || raw.w > 0.7) {
      // Bunches 7.5 m apart, one beam each way.
      float to = raw.w < 0.3 ? 1.0 : -1.0;
      float bunch = pow(0.5 + 0.5 * cos(6.2831853 * (p.x * 64.0 / 7.48 - to * time * 0.42)), 60.0);
      bright = bright * 0.10 + 3.0 * bunch;
    } else p += 0.0016 * vec3(sin(time * 0.21 + one * 40.0), sin(time * 0.17 + other * 50.0), cos(time * 0.19 + one * 60.0));
  } else if (as == 5) {
    // Out from the collision, then the light of it goes.
    float r = length(p) * 50.0;
    float front = beat[w] * 16.0;
    bright *= smoothstep(0.02, 0.9, r) * smoothstep(front, front - 0.5, r) * exp(-1.6 * beat[w]) * 1.5 + 5.0 * exp(-abs(r - front) * 1.6) * step(r, front) * exp(-beat[w]);
  } else if (as == 6) {
    // Two protons come, meet, and are something else.
    float hit = beat[w] - 0.42;
    if (raw.w < 0.3) {
      float to = raw.w < 0.12 ? -1.0 : 1.0;
      p.x += to * max(-hit, 0.0) * 1.15;
      bright *= hit < 0.0 ? 1.0 : exp(-hit * 26.0);
    } else {
      float front = max(hit, 0.0) * 1.25;
      float r = length(p);
      bright *= step(0.0, hit) * (smoothstep(front, front - 0.03, r) * exp(-3.0 * hit) + 3.0 * exp(-abs(r - front) * 60.0) * exp(-2.0 * hit));
    }
  } else if (as == 7) {
    // Alive, or never at rest: each point about its place.
    vec3 phase = 6.2831853 * vec3(one, other, hash(id, 9u));
    p += beat[w] * sin(time * (0.7 + 1.6 * vec3(other, one, other)) + phase);
  } else if (as == 9) {
    // A living cell: its membranes shine where they are seen edge on; what
    // swims to it beats its tail.
    float r = length(p);
    vec3 e = normalize(way[w] * p);
    float rim = pow(1.0 - abs(e.z), 2.2);
    if (raw.w < 0.20) bright *= 0.10 + 2.4 * rim;
    else if (raw.w > 0.40 && raw.w < 0.47) bright *= 0.16 + 1.9 * rim;
    else if (raw.w < 0.46) bright *= 0.42;
    if (raw.w > 0.86) {
      bright *= raw.w > 0.95 && r > 0.3 ? 1.5 : 0.8;
      if (r > 0.3) p += 0.0022 * sin(time * 9.0 - r * 210.0) * normalize(vec3(p.y, -p.x, 0.4));
    } else p += beat[w] * sin(time * (0.7 + 1.6 * vec3(other, one, other)) + 6.2831853 * vec3(one, other, one));
  } else if (as == 8) {
    // A wave: a point is where the electron might be found, a moment.
    bright *= 0.4 + 1.2 * pow(0.5 + 0.5 * sin(time * (0.8 + 1.4 * other) + 6.2831853 * one), 2.0);
  } else if (as == 10) {
    // Around a black hole, lengths in its radii: the nearer the faster, and
    // what comes toward the eye is brighter (Doppler).
    vec3 q = p * 120.0;
    float r = length(q.xz);
    if (raw.w < 0.6) {
      float t = time * 3.0 * sqrt(0.5 / (r * r * r));
      q.xz = mat2(cos(t), -sin(t), sin(t), cos(t)) * q.xz;
      float fast = sqrt(0.5 / max(r - 1.0, 1.0));
      bright *= pow(1.0 / (1.0 + fast * normalize(way[w] * vec3(q.z, 0.0, -q.x)).z), 3.0);
    } else bright *= 0.25 + 1.7 * pow(0.5 + 0.5 * cos(abs(q.y) * 0.55 - time * 2.4), 6.0);
    p = q / 120.0;
  } else if (as == 11) {
    // Down and down: the net grows until it is itself again, twice as fine;
    // and the nearer the bottom, the more it boils.
    float turn = fract(beat[w] * 9.0 + time * 0.05);
    p *= exp2(turn);
    bright *= smoothstep(0.55, 0.25, length(p)) * exp2(turn) * (raw.w > 0.5 ? turn : 1.0);
    float boil = beat[w] * beat[w] * 0.022;
    p += boil * (sin(p.yzx * 33.0 + time * vec3(1.7, 2.1, 1.3)) + sin(p.zxy * 57.0 - time * vec3(2.3, 1.9, 2.7)));
    p += boil * 0.8 * sin(p.yzx * 141.0 + time * 3.1);
  } else if (as == 12) {
    float r = length(p);
    if (raw.w > 0.52 && raw.w < 0.60) bright *= 0.35 + 2.4 * pow(0.5 + 0.5 * cos(r * 150.0 - time * 3.0), 8.0);
    else if (raw.w > 0.66 && raw.w < 0.74) {
      // The gas that comes, in pulses, the nearer the faster.
      float t = time * 0.02 / (r + 0.06);
      p.xz = mat2(cos(t), -sin(t), sin(t), cos(t)) * p.xz;
      bright *= 0.45 + 1.5 * pow(0.5 + 0.5 * cos(r * 70.0 + time * 1.3), 4.0);
    } else if (raw.w > 0.76 && raw.w < 0.80) bright *= 4.0 + 0.7 * sin(time * 1.3) + 0.5 * sin(time * 3.1 + 1.0);
    else p += 0.0016 * sin(time * vec3(0.31, 0.23, 0.27) + p.yzx * 60.0);
  } else if (as == 13) {
    // The half of the sky that faces the eye; and light that has left goes on
    // leaving.
    float r = length(p);
    bright *= 0.05 + 1.5 * smoothstep(0.05, 0.65, -normalize(way[w] * p).z);
    if (r > 0.4285) {
      float gone = fract((r - 0.43) / 0.065 + time * 0.05);
      p *= (0.425 + 0.34 * gone) / r;
      bright *= 0.8 * (1.0 - gone);
    }
  }
  if (as == 5 || as == 6 || as == 4) {
    bright = mix(bright, even, still);
    p = mix(p, rest, still);
  }
  look.tint = c * shine[w] * bright;
  look.thick = 1.7 * pow(close, 1.2);
  look.at = way[w] * p + from[w];
  if (as == 10) {
    // The disc's dust goes past the eye: what is nearest is let go.
    look.tint *= smoothstep(0.08, 0.50, look.at.z);
    look.grow *= 0.75;
    // The hole bends the light of what is behind it; beat is its radius.
    float much;
    look.at = lensed(look.at, from[w], beat[w], false, much);
  }
  return look;
}
// The point drawn for a group of so many: any of them, or the first mesh would
// keep one row and lose the next.
uint chosen(uint v) {
  return v * each + min(uint(hash(v, 30u) * float(each)), each - 1u);
}
Look look(int kind, int w, uint id) {
  if (kind == 0) return universe(id, false);
  if (kind == 2) return loops(id);
  return thing(w, id);
}
// Where a point is to be, and how free it is: it changes shape, or none.
Look whole(uint id, out float free) {
  Look a = look(kindA, 0, id);
  free = 0.0;
  if (morph > 0.0) {
    Look b = look(kindB, 1, id);
    // The change goes through the shape as a wave: what is near leaves
    // together, and is near again when it comes.
    float wave = 0.5 + 0.25 * (sin(dot(a.at, vec3(3.1, 4.7, 2.3))) + sin(dot(b.at, vec3(-4.1, 2.9, 3.7)) + 1.0));
    float wait = 0.40 * (0.8 * wave + 0.2 * hash(id, 10u));
    float e = clamp((morph - wait) / 0.60, 0.0, 1.0);
    e = e * e * e * (e * (e * 6.0 - 15.0) + 10.0);
    float mid = 4.0 * e * (1.0 - e);
    vec3 q = mix(a.at, b.at, e);
    // On the way, a slow swirl.
    q += mid * 0.045 * vec3(sin(q.y * 6.0 + time * 0.4) + sin(q.z * 9.0), sin(q.z * 7.0 - time * 0.3) + sin(q.x * 8.0), sin(q.x * 5.0 + q.y * 6.0));
    a.at = q;
    a.tint = mix(a.tint, b.tint, e) * (1.0 + 0.8 * mid);
    a.grow = mix(a.grow, b.grow, e);
    a.over = mix(a.over, b.over, e);
    a.thick = mix(a.thick, b.thick, e);
    free = mid;
  }
  if (open > 0.0) {
    Look c = universe(id, true);
    float e = clamp((open - 0.35 * hash(id, 10u)) / 0.65, 0.0, 1.0);
    e = e * e * (3.0 - 2.0 * e);
    a.at = mix(a.at, c.at, e);
    a.tint = mix(a.tint, c.tint, e);
    a.grow = mix(a.grow, c.grow, e);
    a.over = mix(a.over, 1.0, e);
    a.thick = mix(a.thick, c.thick, e);
    free = max(free, 4.0 * e * (1.0 - e));
  }
  return a;
}
`;
/** The finger, as every shader that is touched knows it. */
const TOUCH = `
// Where it is in the picture, in halves of its narrow side; how wide it is,
// and how much of it is there.
uniform vec4 finger;
uniform float shiver;
// How far matter is kept from it on the side \`from\`: the edge trembles, as a
// drop does that is touched.
float edge(vec2 from, float time) {
  float a = atan(from.y, from.x);
  float wave = 0.5 * sin(3.0 * a + time * 23.0) + 0.4 * sin(5.0 * a - time * 31.0) + 0.3 * sin(8.0 * a + time * 43.0);
  return finger.z * finger.w * (1.0 + shiver * wave);
}
// Where what was \`l\` away from it is kept: matter gives way and crowds at the
// edge \`r\`, and what is far hardly moves.
float kept(float l, float r) {
  float a = l * l, b = r * r;
  return sqrt(sqrt(a * a + b * b));
}
`;
/** Moves every point: a finger parts the matter, the fluid carries it, and it
 * is called back to its place, where it trembles before it rests. */
const LIVE = `${MATTER}${TOUCH}
layout(location = 0) in vec4 before;
layout(location = 1) in vec4 going;
// Where it is, and its size; its light, and in one number how far it is seen
// through the solids and how thick its gas; how far it is from its place, and
// how warm; its speed.
out vec4 place, light, astray, speed;
uniform sampler2D tide;
// The sheet of fluid: its middle in the picture, its side, and how many cells.
uniform vec4 sheet;
uniform float dt, calm;
uniform vec3 swing;
void main() {
  uint id = chosen(uint(gl_VertexID));
  float free;
  Look a = whole(id, free);
  vec3 d = before.xyz, v = going.xyz;
  float heat = before.w;
  float own = hash(id, 21u), other = hash(id, 22u);
  float z = max(a.at.z, 0.05);
  if (dt > 0.0 && a.at.z > 0.05) {
    // One unit of the picture, at that depth.
    float deep = z / 1.5;
    vec2 from = a.at.xy / deep - finger.xy;
    float l = max(length(from), 1e-4);
    vec2 away = from / l;
    float r = edge(from, time);
    float touched = r > 1e-3 ? finger.w * smoothstep(2.4 * r, 0.8 * r, l) : 0.0;
    heat = max(heat * exp(-dt * 0.85), touched);
    // Its place while the finger is there: aside, before it or behind it.
    vec3 goal = vec3(away, (own - 0.5) * 1.3) * (kept(l, r) - l) * deep;
    // Matter is never quite still: slow currents go through what is a gas.
    vec3 q = a.at;
    goal += calm * 0.022 * z * vec3(
      sin(q.y * 5.1 + time * 0.35) + sin(q.z * 7.3 - time * 0.27),
      sin(q.z * 6.1 - time * 0.31) + sin(q.x * 5.7 + time * 0.23),
      sin(q.x * 6.7 + q.y * 4.9 + time * 0.29));
    vec4 t = texture(tide, ((a.at.xy + d.xy) / deep - sheet.xy) / sheet.z + 0.5);
    float scale = sheet.z / sheet.w * deep;
    vec3 flow = vec3(t.xy, (own - 0.5) * 4.0 * t.w) * scale;
    // Warm, or changing shape, matter melts: it follows the fluid. Cold, it
    // holds its shape.
    float melt = clamp(heat + 0.75 * free + calm, 0.0, 1.0);
    // Few are much slower than the others, few much faster: what comes back
    // together has no edge.
    float bell = (other + hash(id, 23u) + hash(id, 24u)) / 3.0;
    float stiff = mix(12.0, 2.8, melt) * (0.5 + bell);
    // The speed at the end of the step answers to the place at its end: never
    // unstable, however long a picture takes.
    float pull = stiff * stiff, drag = mix(1.2, 6.5, melt);
    v = (v + dt * (pull * (goal - d) + drag * flow)) / (1.0 + dt * (drag + 0.30 * stiff) + dt * dt * pull);
    // The view turned by a hand: matter is late.
    d -= cross(swing, a.at - vec3(0.0, 0.0, focus)) * dt * (0.35 + 0.4 * own);
    d += v * dt;
    // Nothing stays under the finger: what is pushed crowds at its edge, some
    // against it and some behind.
    vec2 here = (a.at.xy + d.xy) / deep - finger.xy;
    float h = max(length(here), 1e-4);
    float under = r * (0.90 + 0.30 * own * own) - h;
    if (under > 0.0) {
      vec2 n = here / h;
      d.xy += n * under * deep * (1.0 - exp(-dt * 38.0));
      v.xy += n * max(under * deep * 9.0 - dot(v.xy, n), 0.0);
    }
    float most = 0.9 * z;
    float gone = length(d);
    if (gone > most) d *= most / gone;
    // What the sound lights as it passes.
    a.tint *= clamp(1.0 + t.z * 0.010, 0.55, 2.2);
  } else {
    d *= 0.9;
    v *= 0.8;
    heat *= 0.95;
  }
  // Touched, it trembles, each grain at its own beat; and all together, as a
  // skin that rings: waves leave the finger through the crowd at its edge.
  float shake = heat * heat;
  vec3 tremor = sin(time * (34.0 + 30.0 * own) + 6.2831853 * vec3(own, other, own + other)) * 0.0030 * shake * z;
  vec2 out_ = (a.at.xy + d.xy) / z * 1.5 - finger.xy;
  float off = length(out_);
  tremor.xy += out_ / max(off, 1e-4) * sin(time * 47.0 - off / max(finger.z, 1e-3) * 8.0) * 0.055 * finger.z * finger.w * shake * z / 1.5;
  place = vec4(a.at + d + tremor, a.grow);
  light = vec4(mix(a.tint, vec3(0.75, 0.88, 1.15) * dot(a.tint, vec3(0.4)), 0.3 * shake) * (1.0 + 0.6 * shake), a.over + 8.0 * floor(a.thick * 16.0 + 0.5));
  astray = vec4(d, heat);
  speed = vec4(v, 0.0);
  gl_Position = vec4(0.0);
}`;
/** Points drawn where they are to be, and not touched: the small things of the
 * cone, too far; and all of them, where a graphics card cannot move them. */
const STILL = `${MATTER}
uniform float weigh;
void main() {
  float free;
  Look a = whole(chosen(uint(gl_VertexID)), free);
  tint = a.tint * weigh * (mist > 0.0 ? a.thick : 1.0);
  show(a.at, size * a.grow / max(a.at.z, 0.02), a.over);
}`;
/** The points where they are: each with the one before it and the one after,
 * its neighbours; close to them, finer grains fill the way between. */
const GRAIN = `${HEAD}
layout(location = 0) in vec4 back;
layout(location = 1) in vec4 at;
layout(location = 2) in vec4 on;
layout(location = 3) in vec4 light;
uniform float weigh;
uniform int which;
// The way to a neighbour along the line, or none: it may still be far.
vec3 near_(vec3 to, float most) {
  float gap = length(to) / most;
  return gap < 1.0 ? to : to / (gap * gap * gap);
}
void main() {
  vec3 q = at.xyz;
  float much = weigh;
  if (which > 0) {
    // Somewhere between the point and its two neighbours, and as few of them
    // bright as of the points.
    uint id = uint(gl_VertexID), k = uint(which) * 8u + 40u;
    vec3 a = near_(back.xyz - q, 0.06 * q.z), b = near_(on.xyz - q, 0.06 * q.z);
    float u = hash(id, k), v = hash(id, k + 1u);
    if (u + v > 1.0) { u = 1.0 - u; v = 1.0 - v; }
    vec3 h = vec3(hash(id, k + 2u), hash(id, k + 3u), hash(id, k + 4u)) + vec3(hash(id, k + 6u), hash(id, k + 7u), hash(id, k + 200u)) - 1.0;
    q += a * u + b * v + h * 0.5 * max(length(a), length(b));
    much *= 0.4 + 3.0 * few(hash(id, k + 5u));
  }
  float thick = floor(light.w / 8.0);
  tint = light.rgb * much * (mist > 0.0 ? thick / 16.0 : 1.0);
  show(q, size * at.w / max(q.z, 0.02), light.w - 8.0 * thick);
}`;
const LOOPS = `${HEAD}${TOUCH}
layout(location = 0) in vec3 at;
uniform mat3 knot;
uniform vec3 knotAt;
uniform float points, fresh, grown, time;
void main() {
  uint which = uint(gl_VertexID) / uint(points);
  float along = 6.2831853 * float(uint(gl_VertexID) % uint(points)) / points;
  vec3 middle = vec3(hash(which, 11u), hash(which, 12u), hash(which, 13u)) - 0.5;
  float own = 0.025 + 0.05 * hash(which, 14u);
  vec3 q = knot * ((middle * 1.3 + at * own) * grown) + knotAt;
  // A string gives way to the finger, and rings.
  float deep = max(q.z, 0.05) / 1.5;
  vec2 from = q.xy / deep - finger.xy;
  float l = max(length(from), 1e-4), r = edge(from, time);
  float touched = r > 1e-3 ? smoothstep(2.6 * r, 0.9 * r, l) * finger.w : 0.0;
  q.xy += from / l * (kept(l, r) - l + 0.018 * touched * sin(time * 46.0 + along * 5.0)) * deep;
  vec3 warm = mix(vec3(1.0, 0.45, 0.22), vec3(0.45, 0.75, 1.0), hash(which, 15u));
  // What runs along a string, one way round it and the other.
  float wave = pow(0.5 + 0.5 * cos(2.0 * along - time * 1.3 + 90.0 * own), 4.0)
    + pow(0.5 + 0.5 * cos(3.0 * along + time * 1.0 + 40.0 * own), 4.0);
  tint = mix(warm, vec3(1.0), 0.06 + 0.16 * wave) * fresh * (0.08 + 0.21 * wave) * (1.0 + 1.5 * touched) / (0.5 + max(q.z, 0.0));
  tint *= smoothstep(${String(NEAR)}, 0.09, q.z);
  gl_Position = placed(q, 1.0);
  gl_PointSize = clamp(3.6 / max(q.z, 0.05), 2.2, 13.0) * max(1.0, soft / 24.0);
}`;
/** A circle around the cone, at `h` from the reader. */
const HOOP = `${HEAD}
uniform mat3 cone;
uniform vec3 coneAt, held, colour;
uniform float h, wide;
void main() {
  float t = float(gl_VertexID) / 720.0 * 6.2831853;
  vec3 q = cone * (vec3(h, vec2(cos(t), sin(t)) * abs(h) * wide) - held) + coneAt;
  tint = colour;
  show(q, size / max(q.z, 0.02), 1.0);
}`;
const DOT = `#version 300 es
precision mediump float;
in vec3 tint;
out vec4 colour;
void main() {
  vec2 d = gl_PointCoord * 2.0 - 1.0;
  float f = 1.0 - dot(d, d);
  if (f < 0.0) discard;
  colour = vec4(tint * f * f, 1.0);
}`;
/** A pass that draws nothing: it moves. */
const NOTHING = `#version 300 es
precision mediump float;
out vec4 colour;
void main() { colour = vec4(0.0); }`;
const WHOLE = `#version 300 es
out vec2 uv;
void main() {
  uv = vec2(gl_VertexID == 1 ? 2.0 : 0.0, gl_VertexID == 2 ? 2.0 : 0.0);
  gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
}`;
/** Halves a picture with the thirteen readings of Jimenez (2014); the first
 * time, keeps of it what is brighter than `floor_`, where solids are seen. */
const DOWN = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D source;
uniform vec2 texel;
uniform float floor_;
out vec4 colour;
vec3 at(float x, float y) {
  vec3 c = min(texture(source, uv + texel * vec2(x, y)).rgb, vec3(60.0));
  float most = max(c.r, max(c.g, c.b));
  return c * max(most - floor_, 0.0) / max(most, 1e-4);
}
void main() {
  vec3 c = at(0., 0.) * .125 + (at(-2., 2.) + at(2., 2.) + at(-2., -2.) + at(2., -2.)) * .03125
    + (at(0., 2.) + at(-2., 0.) + at(2., 0.) + at(0., -2.)) * .0625
    + (at(-1., 1.) + at(1., 1.) + at(-1., -1.) + at(1., -1.)) * .125;
  colour = vec4(c, 1.0);
}`;
const UP = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D source;
uniform vec2 texel;
uniform float weight;
out vec4 colour;
vec3 at(float x, float y) { return texture(source, uv + texel * vec2(x, y)).rgb; }
void main() {
  colour = vec4((at(0., 0.) * 4. + (at(-1., 0.) + at(1., 0.) + at(0., 1.) + at(0., -1.)) * 2.
    + at(-1., 1.) + at(1., 1.) + at(-1., -1.) + at(1., -1.)) / 16. * weight, 1.0);
}`;
/** What is drawn whole, and not by points, is touched too. Gas parts as they
 * do, and is carried away: each place shows what has come to it. What is firm
 * is seen as through water, which the finger presses. */
const LIQUID = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D source, tide, wake;
uniform vec4 sheet;
uniform vec2 aside, halves;
uniform float loose, time, much;
out vec4 colour;
${TOUCH}
void main() {
  vec2 p = (uv * 2.0 - 1.0 - aside) * halves;
  vec2 c = (p - sheet.xy) / sheet.z + 0.5, e = vec2(1.0 / sheet.w, 0.0);
  vec2 come = texture(wake, c).xy * sheet.z / sheet.w;
  vec2 slope = vec2(texture(tide, c + e.xy).z - texture(tide, c - e.xy).z, texture(tide, c + e.yx).z - texture(tide, c - e.yx).z);
  vec2 off = p - finger.xy;
  float r = max(edge(off, time), 1e-4), l = max(length(off), 1e-4);
  vec2 away = off / l;
  float near = exp(-1.4 * l * l / (r * r));
  float ring = sin(time * 47.0 - l / finger.z * 8.0) * smoothstep(2.4 * r, 0.8 * r, l) * finger.w;
  // Where the matter now at the edge was, before the finger came.
  float a = l * l, b = r * r;
  float home = sqrt(sqrt(max(a * a - b * b, 0.0)));
  float crowd = min(a / max(home * home, 1e-6), 2.4);
  vec2 firm = off * 0.42 * finger.w * near + away * ring * 0.010;
  vec2 gas = away * (l - home + ring * 0.055 * finger.z);
  vec2 q = p - much * (come * mix(0.12, 0.9, loose) + mix(firm, gas, loose) + clamp(slope * 0.0016, -0.03, 0.03));
  // As the finger leaves, what it had parted comes back and fills the place.
  float hole = smoothstep(0.74 * r, 1.26 * r, l) * mix(1.0, crowd, 0.7);
  float there = mix(1.0, hole, loose * finger.w * finger.w);
  colour = vec4(texture(source, (q / halves + aside) * 0.5 + 0.5).rgb * there, 1.0);
}`;
const FINISH = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D sharp, halo, haze;
uniform vec3 veil;
uniform float exposure, time, moved, film;
uniform mat3 back;
uniform vec2 focal, aside;
out vec4 colour;
float corner(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec2 o = vec2(0.0, 1.0);
  return mix(
    mix(mix(corner(i), corner(i + o.yxx), f.x), mix(corner(i + o.xyx), corner(i + o.yyx), f.x), f.y),
    mix(mix(corner(i + o.xxy), corner(i + o.yxy), f.x), mix(corner(i + o.xyy), corner(i + o.yyy), f.x), f.y),
    f.z);
}
// The fog of the first light, before it lifts: thick and thin, in the frame
// of the sky and not of the screen, and never still.
float fogged() {
  vec3 way = back * normalize(vec3((uv * 2.0 - 1.0 - aside) / focal, 1.0));
  float slow = moved * 0.06;
  float f = 0.0, much = 0.5;
  vec3 p = way * 2.6 + vec3(0.0, slow, 7.0);
  for (int i = 0; i < 4; i++) {
    f += much * noise(p);
    p = p.yzx * 2.1 + vec3(slow, 3.1, f);
    much *= 0.5;
  }
  return 0.25 + 5.0 * f * f * f;
}
void main() {
  // Half precision overflows where a thousand points meet: held below.
  vec3 c = min(texture(sharp, uv).rgb, 200.0) + min(texture(halo, uv).rgb, 200.0) * 0.5 + min(texture(haze, uv).rgb, 200.0);
  vec2 d = uv - 0.5;
  c *= exposure;
  if (dot(veil, veil) > 0.0) c += veil * (1.0 - 0.55 * dot(d, d)) * fogged();
  // Bright light goes white through its own colour, and never clips.
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  vec3 calm = mix(c / (1.0 + l), c / (1.0 + c), 0.6);
  if (film > 0.0) {
    // What a camera sees is kept as on film: deep shadows, lamps that burn
    // (Hill's fit of the Academy's curve, 2015).
    vec3 f = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c;
    f = (f * (f + 0.0245786) - 0.000090537) / (f * (0.983729 * f + 0.4329510) + 0.238081);
    f = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * f;
    calm = mix(calm, clamp(f, 0.0, 1.0), film);
  }
  c = pow(max(calm, 0.0), vec3(1.0 / 2.2));
  // A grain under one step of the screen, so that no band shows.
  c += (fract(sin(dot(gl_FragCoord.xy + time, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  colour = vec4(c, 1.0);
}`;

/** The universe in its box. */
export interface Web {
  layer: number;
  target: Vec3;
  reach: number;
  lit: number;
  gas: number;
  heat: Vec3;
  contrast: number;
  lattice: number;
  /** How much matter takes the colour of what is not seen. */
  cold: number;
  /** How soon the light is lost on its way. */
  fog: number;
  /** Turn and size, then where its middle is before the eye. */
  way: Mat3;
  from: Vec3;
}
export interface Thing {
  id: string;
  palette: Float32Array;
  way: Mat3;
  from: Vec3;
  lit: number;
  /** How it moves, and one number of that movement. */
  play: number;
  beat: number;
  /** Above 1, seen through what is before it. */
  over: number;
  /** The star the hole tears: how its table is seen, and how far down it. */
  star?: { way: Mat3; at: number };
}
export interface Knot {
  way: Mat3;
  from: Vec3;
  lit: number;
  grown: number;
}
export interface Cone {
  way: Mat3;
  from: Vec3;
  held: Vec3;
  lit: number;
  past: Float32Array;
  tone: Float32Array;
  shining: Float32Array;
  hoops: { h: number; colour: Vec3 }[];
  things: Thing[];
}
export type Shape = { web: true } | { knot: true } | { thing: Thing };
/** A finger on the picture, in halves of its narrow side. */
export interface Finger {
  x: number;
  y: number;
  /** How wide it is, and how much of it is there, 0 to 1. */
  radius: number;
  there: number;
}
export interface Picture {
  /** The matter is in the first shape, or on its way to the second. */
  shape: Shape;
  next: Shape | null;
  morph: number;
  web: Web;
  knot: Knot;
  strings: Float32Array | null;
  cone: Cone | null;
  /** How open the cone is. */
  open: number;
  /** How far off is what is sharp, the size of a point there. */
  focus: number;
  size: number;
  /** The fog of light over it all, and the turn from the eye to its frame. */
  veil: Vec3;
  back: Mat3;
  exposure: number;
  /** Where the middle of the scene is, in halves of the screen. */
  aside: [number, number];
  /** The lens: how much what is not in focus spreads. */
  blur: number;
  /** The gas between the points. */
  gas: number;
  /** What must be brighter than this to have a halo. */
  floor: number;
  time: number;
  /** The part of the points drawn: 1, a half, a quarter… */
  part: number;
  finger: Finger;
  /** Seconds since the last picture, 0 where nothing may move. */
  dt: number;
  /** How the hand turns the view, a turn a second about each axis. */
  swing: Vec3;
  /** How much matter moves by itself, 0 to 1. */
  calm: number;
  /** How many times closer than it is made to be seen from. */
  near: number;
  /** Grains for each point: more, and finer, as one comes closer. */
  grains: number;
  /** How much of the last touch is still seen, 0 to 1; and how much the edge
   * of what the finger parts trembles. */
  touched: number;
  shiver: number;
  /** Draws what is solid, under the points; whether it has fine edges. */
  solid: { draw: (view: View) => void; fine: boolean } | null;
  /** How much what is drawn whole is a gas under a finger, 0 to 1. */
  loose: number;
  /** How much the tones are those of a film, 0 to 1. */
  film: number;
}
/** What the solids need to draw where the points do. */
export interface View {
  focal: [number, number];
  aside: [number, number];
  width: number;
  height: number;
  /** The picture drawn into, bound: what draws elsewhere comes back to it. */
  into: WebGLFramebuffer;
}

/** How wide the cone opens. */
export const OPEN = 0.4;
/** The side of the sheet of fluid, in halves of the screen's long side. */
export const SHEET = 2.24;

export interface Scene {
  gl: WebGL2RenderingContext;
  state(index: number, data: Uint16Array): void;
  /** A shape of today, whole, or small for the cone. */
  form(id: string, data: Uint16Array, small: boolean): void;
  forget(id: string): void;
  /** The passage of a star by the hole, as forge.ts tells it. */
  fall(data: Uint16Array, wide: number, high: number): void;
  /** The sheet of fluid, `cells` by `cells`, as flow.ts tells it. */
  tide(data: Float32Array, cells: number): void;
  draw(picture: Picture): void;
}
export interface Program {
  (name: string): WebGLUniformLocation | null;
  use(): void;
}
/** What GLSL leaves undefined, and a phone's graphics card may give as no
 * number at all: a power of less than nothing, where a cosine falls a hair
 * under -1, and a step whose edges go down. Every shader asks these instead. */
const SURE = `
float powered(float x, float y) { return pow(max(x, 0.0), y); }
vec3 powered(vec3 x, vec3 y) { return pow(max(x, 0.0), y); }
float stepped(float from, float to, float x) {
  float t = clamp((x - from) / (to - from), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}
#define pow powered
#define smoothstep stepped
`;
export function programs(
  gl: WebGL2RenderingContext,
): (vertex: string, fragment: string, told?: string[]) => Program {
  return (vertex, fragment, told) => {
    const made = gl.createProgram();
    for (const [kind, text] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(kind);
      if (shader === null) throw new Error("shader");
      gl.shaderSource(shader, text.replace(/^#version .*\n(precision .*\n)*/, `$&${SURE}`));
      gl.compileShader(shader);
      if (gl.getShaderParameter(shader, gl.COMPILE_STATUS) !== true && !gl.isContextLost())
        throw new Error(gl.getShaderInfoLog(shader) ?? "shader");
      gl.attachShader(made, shader);
    }
    if (told !== undefined) gl.transformFeedbackVaryings(made, told, gl.SEPARATE_ATTRIBS);
    gl.linkProgram(made);
    if (gl.getProgramParameter(made, gl.LINK_STATUS) !== true && !gl.isContextLost())
      throw new Error(gl.getProgramInfoLog(made) ?? "program");
    const places = new Map<string, WebGLUniformLocation | null>();
    return Object.assign(
      (name: string) => {
        if (!places.has(name)) places.set(name, gl.getUniformLocation(made, name));
        return places.get(name) ?? null;
      },
      {
        use: (): void => {
          gl.useProgram(made);
        },
      },
    );
  };
}

/** A scene of `total` points, a power of 2 no less than the universe's, and
 * strings of `loopPoints` places each. */
export function scene(canvas: HTMLCanvasElement, total: number, loopPoints: number): Scene {
  const context = canvas.getContext("webgl2", {
    antialias: false,
    alpha: false,
    powerPreference: "high-performance",
  });
  if (context === null)
    throw new Error(tr("this browser has no WebGL 2", "ce navigateur n’a pas WebGL 2"));
  const gl = context;
  const half =
    gl.getExtension("EXT_color_buffer_float") !== null ||
    gl.getExtension("EXT_color_buffer_half_float") !== null;
  const program = programs(gl);
  const live = program(LIVE, NOTHING, ["place", "light", "astray", "speed"]);
  const grain = program(GRAIN, DOT);
  const still = program(STILL, DOT);
  const loops = program(LOOPS, DOT);
  const hoop = program(HOOP, DOT);
  const down = program(WHOLE, DOWN);
  const up = program(WHOLE, UP);
  const liquid = program(WHOLE, LIQUID);
  const finish = program(WHOLE, FINISH);

  const layers = (side: number, depth: number): WebGLTexture => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA16UI, side, side, depth);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, p, gl.NEAREST);
    return texture;
  };
  const states = layers(SIDE, LAYERS);
  const wide = Math.sqrt(total);
  if (!Number.isInteger(wide)) throw new Error("the points must fill a square");
  const forms = layers(wide, SLOTS);
  const rows = SMALL / wide;
  const strings = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, strings);
  for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);

  const none = gl.createVertexArray();
  const line = gl.createVertexArray();
  const ink = gl.createBuffer();
  gl.bindVertexArray(line);
  gl.bindBuffer(gl.ARRAY_BUFFER, ink);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

  // What a point is from a picture to the next: where it is and its light,
  // written then read; how far from its place and how fast, read from one
  // buffer while the other is written.
  const FOUR = 16;
  const held = (count: number): WebGLBuffer => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, count * FOUR, gl.DYNAMIC_COPY);
    return buffer;
  };
  gl.bindVertexArray(null);
  // One place more at each end: the first and the last have a neighbour too.
  const [place, light] = [held(total + 2), held(total + 2)];
  const lives = [0, 1].map(() => ({
    astray: held(total),
    speed: held(total),
    array: gl.createVertexArray(),
    feedback: gl.createTransformFeedback(),
  }));
  for (const [i, own] of lives.entries()) {
    gl.bindVertexArray(own.array);
    for (const [at, buffer] of [own.astray, own.speed].entries()) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, 4, gl.FLOAT, false, 0, 0);
    }
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    const to = lives[1 - i];
    if (to === undefined) continue;
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, own.feedback);
    for (const [at, buffer] of [place, light, to.astray, to.speed].entries())
      if (at < 2) gl.bindBufferRange(gl.TRANSFORM_FEEDBACK_BUFFER, at, buffer, FOUR, total * FOUR);
      else gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, at, buffer);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
  }
  let turn = 0;
  /** Whether this card moves the points: known once it has been asked to. */
  let moves: boolean | null = null;
  function moved(): boolean {
    const first = new Float32Array(4);
    gl.bindBuffer(gl.COPY_READ_BUFFER, place);
    gl.getBufferSubData(gl.COPY_READ_BUFFER, FOUR, first);
    gl.bindBuffer(gl.COPY_READ_BUFFER, null);
    return gl.getError() === gl.NO_ERROR && first.every(Number.isFinite) && (first[3] ?? 0) > 0;
  }
  /** The points as they are read: all, or one in so many for the gas. */
  const reading = new Map<number, WebGLVertexArrayObject>();
  const read = (every: number): WebGLVertexArrayObject => {
    const had = reading.get(every);
    if (had !== undefined) return had;
    const array = gl.createVertexArray();
    gl.bindVertexArray(array);
    for (const [at, buffer, from] of [
      [0, place, 0],
      [1, place, 1],
      [2, place, 2],
      [3, light, 1],
    ] as const) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, 4, gl.FLOAT, false, every * FOUR, from * FOUR);
    }
    // A buffer left bound here could not be written by the points that move.
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    reading.set(every, array);
    return array;
  };
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);
  // Still water, until the first sheet comes.
  let sheet = 1;
  const water = [
    [gl.RGBA16F, gl.RGBA],
    [gl.RG16F, gl.RG],
  ].map(([kind = 0, form = 0]) => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, kind, 1, 1, 0, form, gl.FLOAT, new Float32Array(4));
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
    return { texture, kind, form };
  });
  const [tide, wake] = [water[0]?.texture ?? null, water[1]?.texture ?? null];
  let fall: WebGLTexture | null = null;

  // The first layer holds the small shapes, the others one whole shape each.
  const small = new Map<string, number>();
  interface Slot {
    id: string;
    ready: boolean;
  }
  const slots: (Slot | null)[] = Array.from({ length: SLOTS }, () => null);
  slots[0] = { id: "", ready: true };
  // A shape goes to the graphics card a few rows a frame: no frame waits.
  const coming: { slot: number; mine: Slot; data: Uint16Array; row: number }[] = [];
  function carry(): void {
    const next = coming[0];
    if (next === undefined) return;
    if (slots[next.slot] !== next.mine) {
      coming.shift();
      return;
    }
    const many = Math.min(wide - next.row, Math.max(64, Math.floor(262144 / wide)));
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, forms);
    gl.texSubImage3D(
      gl.TEXTURE_2D_ARRAY,
      0,
      0,
      next.row,
      next.slot,
      wide,
      many,
      1,
      gl.RGBA_INTEGER,
      gl.UNSIGNED_SHORT,
      next.data,
      4 * wide * next.row,
    );
    next.row += many;
    if (next.row < wide) return;
    next.mine.ready = true;
    coming.shift();
  }

  interface Target {
    texture: WebGLTexture;
    frame: WebGLFramebuffer;
    w: number;
    h: number;
  }
  let targets: Target[] = [];
  let haze: Target | null = null;
  /** The solids before they are touched: made the first time one is. */
  let spare: Target | null = null;
  let depth: WebGLRenderbuffer | null = null;
  // Where the solids are drawn when their edges must be fine: four readings a
  // pixel, brought to one before the points come.
  let fine: {
    frame: WebGLFramebuffer;
    colour: WebGLRenderbuffer;
    depth: WebGLRenderbuffer;
  } | null = null;
  /** Whether this card can hold it at all. */
  let whole = true;
  const samples = half
    ? Math.min(
        4,
        (gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) as Int32Array)[0] ??
          0,
      )
    : 0;
  let [width, height] = [0, 0];
  /** A picture to draw in, its sides halved `i` times. */
  function target(i: number): Target {
    const w = Math.max(2, width >> i);
    const h = Math.max(2, height >> i);
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    if (half) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    return { texture, frame, w, h };
  }
  function sized(): void {
    if (canvas.width === width && canvas.height === height) return;
    [width, height] = [canvas.width, canvas.height];
    gl.activeTexture(gl.TEXTURE0);
    for (const t of [...targets, haze, spare]) {
      if (t === null) continue;
      gl.deleteTexture(t.texture);
      gl.deleteFramebuffer(t.frame);
    }
    gl.deleteRenderbuffer(depth);
    if (fine !== null) {
      gl.deleteFramebuffer(fine.frame);
      gl.deleteRenderbuffer(fine.colour);
      gl.deleteRenderbuffer(fine.depth);
      fine = null;
    }
    spare = null;
    const made = [0, 1, 2, 3, 4, 5, MISTY].map((i) => target(i));
    haze = made.pop() ?? null;
    targets = made;
    depth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, width, height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, targets[0]?.frame ?? null);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
  }
  function finer(): WebGLFramebuffer | null {
    if (samples < 2) return null;
    if (fine === null) {
      const [frame, colour, deep] = [
        gl.createFramebuffer(),
        gl.createRenderbuffer(),
        gl.createRenderbuffer(),
      ];
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      for (const [buffer, kind, place] of [
        [colour, gl.RGBA16F, gl.COLOR_ATTACHMENT0],
        [deep, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT],
      ] as const) {
        gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, kind, width, height);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, place, gl.RENDERBUFFER, buffer);
      }
      fine = { frame, colour, depth: deep };
      whole = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    }
    return whole ? fine.frame : null;
  }

  const start = performance.now();
  return {
    gl,
    state(index, data) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, states);
      gl.texSubImage3D(
        gl.TEXTURE_2D_ARRAY,
        0,
        0,
        0,
        index,
        SIDE,
        SIDE,
        1,
        gl.RGBA_INTEGER,
        gl.UNSIGNED_SHORT,
        data,
      );
    },
    form(id, data, isSmall) {
      if (isSmall) {
        const at = small.get(id) ?? small.size;
        small.set(id, at);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, forms);
        gl.texSubImage3D(
          gl.TEXTURE_2D_ARRAY,
          0,
          0,
          at * rows,
          0,
          wide,
          rows,
          1,
          gl.RGBA_INTEGER,
          gl.UNSIGNED_SHORT,
          data,
        );
        return;
      }
      if (slots.some((s) => s?.id === id)) return;
      const free = slots.indexOf(null);
      if (free < 0) return;
      const mine = { id, ready: false };
      slots[free] = mine;
      coming.push({ slot: free, mine, data, row: 0 });
    },
    forget(id) {
      const i = slots.findIndex((s) => s?.id === id);
      if (i > 0) slots[i] = null;
    },
    fall(data, wide_, high) {
      fall ??= gl.createTexture();
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, fall);
      gl.texImage3D(
        gl.TEXTURE_2D_ARRAY,
        0,
        gl.RGBA16F,
        wide_,
        high,
        3,
        0,
        gl.RGBA,
        gl.HALF_FLOAT,
        data,
      );
      for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, p, gl.LINEAR);
      for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, p, gl.CLAMP_TO_EDGE);
    },
    tide(data, cells) {
      gl.activeTexture(gl.TEXTURE0);
      for (const [i, { texture, kind, form }] of water.entries()) {
        const at = 4 * cells * cells * i;
        gl.bindTexture(gl.TEXTURE_2D, texture);
        if (cells === sheet)
          gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cells, cells, form, gl.FLOAT, data, at);
        else gl.texImage2D(gl.TEXTURE_2D, 0, kind, cells, cells, 0, form, gl.FLOAT, data, at);
      }
      sheet = cells;
    },
    draw(picture) {
      sized();
      carry();
      const main = targets[0];
      if (main === undefined) return;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      // The narrow side of the screen sees the same width of sky.
      const f = 1.5;
      const tall = width < height;
      const focal: [number, number] = tall ? [f, (f * width) / height] : [(f * height) / width, f];
      const { aside, cone, open } = picture;
      const narrow = Math.min(width, height);
      let mist = 0;
      const { finger } = picture;
      // The sheet of fluid is a little more than the screen, whichever way it
      // is held.
      const [w2, h2] = [width / narrow, height / narrow];
      const sheeted = (p: Program): void => {
        gl.uniform4f(p("finger"), finger.x, finger.y, finger.radius, finger.there);
        gl.uniform4f(p("sheet"), -aside[0] * w2, -aside[1] * h2, SHEET * Math.max(w2, h2), sheet);
        gl.uniform1f(p("shiver"), picture.shiver);
        gl.uniform1i(p("tide"), 3);
      };
      const set = (p: Program): ((name: string, v: number) => void) => {
        p.use();
        gl.uniform2fv(p("focal"), focal);
        gl.uniform2fv(p("aside"), aside);
        const one = (name: string, v: number): void => {
          gl.uniform1f(p(name), v);
        };
        one("focus", picture.focus);
        // The size of a point is the same part of the narrow side, whichever
        // it is: a phone held upright has the light of a wide screen.
        one("size", mist > 0 ? (picture.size * narrow) / 2 ** MISTY : picture.size * narrow);
        one("soft", mist > 0 ? narrow / 28 : narrow / 30);
        one("blur", mist > 0 ? 0 : picture.blur * narrow);
        one("mist", mist);
        one("near", picture.near ** 0.75);
        one("close", 1);
        return one;
      };
      const kinds = [picture.shape, picture.next ?? picture.shape].map((s) =>
        "web" in s ? 0 : "knot" in s ? 2 : 1,
      );
      const images = (): void => {
        gl.activeTexture(gl.TEXTURE4);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, fall);
        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_2D, tide);
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, strings);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, forms);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, null);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, states);
      };
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, strings);
      if (picture.strings !== null)
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGB32F,
          loopPoints,
          picture.strings.length / 3 / loopPoints,
          0,
          gl.RGB,
          gl.FLOAT,
          picture.strings,
        );
      // One point of so many, a power of 2: neighbours stay so.
      const each = 2 ** Math.max(0, Math.round(-Math.log2(picture.part)));
      const many = total / each;
      // Many points, each fainter and finer: the same light.
      const finerBy = (many / COUNT) ** -0.26;
      const told = (
        p: Program,
        things: (Thing | null)[],
        all: number,
        one: (n: string, v: number) => void,
      ): void => {
        gl.uniform1i(p("states"), 0);
        gl.uniform1i(p("forms"), 1);
        gl.uniform1i(p("strings"), 2);
        gl.uniform1i(p("fall"), 4);
        const star = fall === null ? undefined : things.find((t) => t?.star !== undefined)?.star;
        one("fallen", star?.at ?? -1);
        if (star !== undefined) gl.uniformMatrix3fv(p("starred"), false, star.way);
        gl.uniform1i(p("side"), wide);
        gl.uniform1ui(p("total"), all);
        one("time", picture.time);
        for (const [w, t] of things.entries()) {
          if (t === null) continue;
          const at = (name: string): WebGLUniformLocation | null => p(`${name}[${String(w)}]`);
          gl.uniformMatrix3fv(at("way"), false, t.way);
          gl.uniform3fv(at("from"), t.from);
          gl.uniform1i(at("play"), t.play);
          gl.uniform1f(at("beat"), t.beat);
          gl.uniform1f(at("over"), t.over);
          gl.uniform1f(at("shine"), t.lit);
          gl.uniform3fv(p(`palette[${String(5 * w)}]`), t.palette);
          const layer = slots.findIndex((s) => s?.id === t.id && s.ready);
          const whole = all === total && layer > 0;
          gl.uniform1i(at("slot"), whole ? layer : 0);
          gl.uniform1i(at("little"), whole ? -1 : (small.get(t.id) ?? 0) * SMALL);
        }
      };
      /** All that says where each point is to be. */
      const matter = (p: Program): ((name: string, v: number) => void) => {
        const one = set(p);
        told(
          p,
          [picture.shape, picture.next].map((s) => (s !== null && "thing" in s ? s.thing : null)),
          total,
          one,
        );
        one("close", picture.near ** 0.5);
        gl.uniform1i(p("kindA"), kinds[0] ?? 0);
        gl.uniform1i(p("kindB"), kinds[1] ?? 0);
        one("morph", picture.next === null ? 0 : picture.morph);
        one("open", cone === null ? 0 : open);
        const { web, knot } = picture;
        one("layer", web.layer);
        one("reach", web.reach);
        one("lit", web.lit);
        one("gas", web.gas);
        one("contrast", web.contrast);
        one("lattice", web.lattice);
        one("cold", web.cold);
        one("fog", web.fog);
        gl.uniform3fv(p("target"), web.target);
        gl.uniform3fv(p("heat"), web.heat);
        gl.uniform3fv(p("webAt"), web.from);
        gl.uniformMatrix3fv(p("web"), false, web.way);
        gl.uniformMatrix3fv(p("knot"), false, knot.way);
        gl.uniform3fv(p("knotAt"), knot.from);
        one("fresh", knot.lit);
        one("grown", knot.grown);
        if (cone !== null) {
          gl.uniformMatrix3fv(p("cone"), false, cone.way);
          gl.uniform3fv(p("coneAt"), cone.from);
          gl.uniform3fv(p("held"), cone.held);
          gl.uniform1fv(p("past"), cone.past);
          gl.uniform1fv(p("shining"), cone.shining);
          gl.uniform3fv(p("tone"), cone.tone);
          one("coneLit", cone.lit);
          one("wide", OPEN);
        }
        return one;
      };

      // First every point is moved, once, whatever reads it after.
      images();
      if (moves !== false) {
        matter(live);
        sheeted(live);
        gl.uniform1ui(live("each"), each);
        gl.uniform1f(live("dt"), picture.dt);
        gl.uniform1f(live("calm"), picture.calm);
        gl.uniform3fv(live("swing"), picture.swing);
        const own = lives[turn];
        turn = 1 - turn;
        gl.bindVertexArray(own?.array ?? null);
        gl.enable(gl.RASTERIZER_DISCARD);
        gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, own?.feedback ?? null);
        gl.beginTransformFeedback(gl.POINTS);
        gl.drawArrays(gl.POINTS, 0, many);
        gl.endTransformFeedback();
        gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
        gl.disable(gl.RASTERIZER_DISCARD);
        moves ??= moved();
      }

      // First what is solid, then the points over it, hidden where it is
      // nearer; the gas between them on a quarter of the picture.
      const solid = picture.solid;
      gl.bindVertexArray(none);
      if (haze !== null && picture.gas > 0) {
        mist = narrow / 116;
        body(haze);
      }
      mist = 0;
      let fineFrame: WebGLFramebuffer | null = null;
      if (solid?.fine === true) fineFrame = finer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fineFrame ?? main.frame);
      gl.viewport(0, 0, width, height);
      gl.depthMask(true);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (solid !== null) {
        gl.bindVertexArray(none);
        solid.draw({ focal, aside, width, height, into: fineFrame ?? main.frame });
      }
      if (fineFrame !== null) {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fineFrame);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, main.frame);
        gl.blitFramebuffer(
          ...([0, 0, width, height, 0, 0, width, height] as const),
          gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT,
          gl.NEAREST,
        );
        gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
      }
      if (solid !== null && picture.touched > 0) {
        gl.activeTexture(gl.TEXTURE0);
        spare ??= target(0);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, main.frame);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, spare.frame);
        gl.blitFramebuffer(
          ...([0, 0, width, height, 0, 0, width, height] as const),
          gl.COLOR_BUFFER_BIT,
          gl.NEAREST,
        );
        gl.bindFramebuffer(gl.FRAMEBUFFER, main.frame);
        gl.bindVertexArray(none);
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        gl.bindTexture(gl.TEXTURE_2D, spare.texture);
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, wake);
        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_2D, tide);
        liquid.use();
        sheeted(liquid);
        gl.uniform1i(liquid("source"), 0);
        gl.uniform1i(liquid("wake"), 2);
        gl.uniform2fv(liquid("aside"), aside);
        gl.uniform2f(liquid("halves"), w2, h2);
        gl.uniform1f(liquid("loose"), picture.loose);
        gl.uniform1f(liquid("much"), picture.touched);
        gl.uniform1f(liquid("time"), picture.time);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      body(main);
      function body(target: Target): void {
        gl.bindFramebuffer(gl.FRAMEBUFFER, target.frame);
        gl.viewport(0, 0, target.w, target.h);
        if (mist > 0) {
          gl.clearColor(0, 0, 0, 1);
          gl.clear(gl.COLOR_BUFFER_BIT);
          gl.disable(gl.DEPTH_TEST);
        } else {
          gl.enable(gl.DEPTH_TEST);
          gl.depthFunc(gl.LEQUAL);
          gl.depthMask(false);
        }
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        const misty = mist > 0;
        if (moves === false) {
          const every = misty ? Math.max(1, many / MIST) : 1;
          images();
          const one = matter(still);
          gl.uniform1ui(still("each"), each * every);
          one("weigh", (COUNT / many) * (misty ? (picture.gas * every) / 4 : 1));
          gl.drawArrays(gl.POINTS, 0, many / every);
          minor();
          return;
        }
        const one = set(grain);
        // As many grains, each smaller: the light of all is the same.
        const grains = misty ? 1 : Math.max(1, picture.grains);
        const size = (picture.size * narrow) / (misty ? 2 ** MISTY : 1);
        one("size", size * finerBy * grains ** -0.4);
        const weigh = (COUNT / many / finerBy ** 2) * grains ** -0.2;
        // A buffer is read by steps of 255 bytes at most.
        const every = misty ? Math.min(15, Math.max(1, Math.round(many / MIST))) : 1;
        gl.bindVertexArray(read(every));
        if (misty) {
          // Each stands for four points: it is as bright as those it replaces.
          one("weigh", (weigh * picture.gas * every) / 4);
          gl.uniform1i(grain("which"), 0);
          gl.drawArrays(gl.POINTS, 0, Math.floor(many / every));
        } else {
          for (let i = 0; i < grains; i++) {
            one("weigh", weigh * Math.min(1, grains - i));
            gl.uniform1i(grain("which"), i);
            gl.drawArrays(gl.POINTS, 0, many);
          }
        }
        gl.bindVertexArray(none);
        minor();
      }
      /** The small things of the cone. */
      function minor(): void {
        if (cone === null) return;
        images();
        const every = mist > 0 ? 4 : 1;
        for (const t of cone.things) {
          if (!small.has(t.id)) continue;
          const one = set(still);
          told(still, [t], SMALL, one);
          gl.uniform1ui(still("each"), every);
          gl.uniform1i(still("kindA"), 1);
          one("morph", 0);
          one("open", 0);
          one("weigh", 2.8 * (mist > 0 ? picture.gas : 1));
          gl.drawArrays(gl.POINTS, 0, SMALL / every);
        }
      }
      if (cone !== null) {
        const one = set(hoop);
        gl.uniformMatrix3fv(hoop("cone"), false, cone.way);
        gl.uniform3fv(hoop("coneAt"), cone.from);
        gl.uniform3fv(hoop("held"), cone.held);
        one("wide", OPEN);
        for (const o of cone.hoops) {
          one("h", o.h);
          gl.uniform3fv(hoop("colour"), o.colour);
          gl.drawArrays(gl.POINTS, 0, 720);
        }
      }
      if (picture.strings !== null && picture.knot.lit > 0.002) {
        const one = set(loops);
        sheeted(loops);
        gl.bindVertexArray(line);
        gl.bindBuffer(gl.ARRAY_BUFFER, ink);
        gl.bufferData(gl.ARRAY_BUFFER, picture.strings, gl.STREAM_DRAW);
        gl.uniformMatrix3fv(loops("knot"), false, picture.knot.way);
        gl.uniform3fv(loops("knotAt"), picture.knot.from);
        one("points", loopPoints);
        one("fresh", picture.knot.lit);
        one("grown", picture.knot.grown);
        one("time", picture.time);
        gl.drawArrays(gl.POINTS, 0, picture.strings.length / 3);
      }
      gl.disable(gl.DEPTH_TEST);
      gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
      gl.bindVertexArray(none);
      gl.disable(gl.BLEND);
      const into = (t: Target, from: Target, p: Program): void => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, t.frame);
        gl.viewport(0, 0, t.w, t.h);
        gl.bindTexture(gl.TEXTURE_2D, from.texture);
        gl.uniform2f(p("texel"), 1 / from.w, 1 / from.h);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };
      gl.activeTexture(gl.TEXTURE0);
      down.use();
      gl.uniform1i(down("source"), 0);
      for (const [i, t] of targets.entries()) {
        const larger = targets[i - 1];
        if (larger === undefined) continue;
        gl.uniform1f(down("floor_"), i === 1 ? picture.floor : 0);
        into(t, larger, down);
      }
      up.use();
      gl.uniform1i(up("source"), 0);
      gl.enable(gl.BLEND);
      gl.uniform1f(up("weight"), 0.8);
      for (let i = targets.length - 1; i > 1; i--) {
        const [smaller, larger] = [targets[i], targets[i - 1]];
        if (smaller !== undefined && larger !== undefined) into(larger, smaller, up);
      }
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, width, height);
      finish.use();
      gl.bindTexture(gl.TEXTURE_2D, main.texture);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, haze?.texture ?? null);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, targets[1]?.texture ?? null);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(finish("sharp"), 0);
      gl.uniform1i(finish("halo"), 1);
      gl.uniform1i(finish("haze"), 2);
      gl.uniform3fv(finish("veil"), picture.veil);
      gl.uniform2fv(finish("focal"), focal);
      gl.uniform2fv(finish("aside"), aside);
      gl.uniformMatrix3fv(finish("back"), false, picture.back);
      gl.uniform1f(finish("moved"), picture.time);
      gl.uniform1f(finish("exposure"), picture.exposure);
      gl.uniform1f(finish("film"), picture.film);
      gl.uniform1f(finish("time"), ((performance.now() - start) / 1000) % 61);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}

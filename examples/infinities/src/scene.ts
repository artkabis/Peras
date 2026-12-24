import { COUNT, N } from "./cosmos.ts";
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

/** Layers of the texture: the mesh, then each state computed. */
export const LAYERS = 22;
/** Places along the cone where its times and colours are given. */
export const MARKS = 33;
const SIDE = Math.sqrt(COUNT);
/** Points of a small shape, kept for the cone. */
export const SMALL = 8192;
/** Shapes held at once: the one seen, its neighbours, and one on its way. */
const SLOTS = 6;
/** Where nothing is nearer: the depth of a point `z` away is 1 - NEAR / z. */
export const NEAR = 0.015;

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp usampler2DArray;
uniform vec2 focal, aside;
uniform float focus, size, soft, blur, mist;
out vec3 tint;
out float edge;
// Mixes the bits of a number (O'Neill's PCG): the same at every frame.
float hash(uint n, uint k) {
  uint h = n * 747796405u + k * 2891336453u;
  h = ((h >> ((h >> 28u) + 4u)) ^ h) * 277803737u;
  return float((h >> 22u) ^ h) * 2.3283064e-10;
}
// Few bright ones among many faint.
float few(float h) { return h * h * h * h; }
void show(vec3 q, float grow, float over) {
  // Out of focus, a point spreads as through a lens, the light its own.
  float lens = blur * abs(1.0 - focus / max(q.z, 0.04));
  float wide = sqrt(grow * grow + lens * lens);
  // The gas between the points: each spread wide and faint, as the kernels
  // of the simulations of gas are, on a coarser picture.
  if (mist > 0.0) wide = mist * (1.0 + 0.4 / max(q.z, 0.2));
  // A point smaller than a pixel keeps its light, not its size.
  float drawn = clamp(wide, 1.4, soft);
  tint *= min(1.0, (grow * grow) / (drawn * drawn)) * smoothstep(${String(NEAR)}, 0.09, q.z);
  gl_PointSize = drawn;
  edge = drawn;
  gl_Position = q.z < ${String(NEAR)} || dot(tint, tint) < 1e-9
    ? vec4(2.0, 2.0, 2.0, 1.0)
    : vec4(q.xy * focal + aside * q.z, q.z - ${String(2 * NEAR)} * over, q.z);
}
`;
const MATTER = `${HEAD}
uniform usampler2DArray states, forms;
uniform highp sampler2D strings;
// How many points in all, a power of 2, and the step that deals them.
uniform uint total, stride;
uniform int kindA, kindB, side;
uniform float morph, open, time, weigh;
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

struct Look { vec3 at; vec3 tint; float grow; float over; };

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
Look universe(uint id, uint rank, bool coned) {
  uint many = total / ${String(COUNT)}u;
  uint cell = rank / many;
  uint x = third(cell), y = third(cell >> 1), z = third(cell >> 2);
  uint self = x + ${String(N)}u * (y + ${String(N)}u * z);
  uint kin = rank % many;
  float f = 0.0;
  uint other = self;
  if (kin > 0u) {
    f = hash(rank, 5u);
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
  // A quarter of the points make the gas of all.
  if (mist > 0.0) shine *= 4.0;
  peak *= mist > 0.0 ? 4.0 : 1.0;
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
    look.tint = (c * shine * lit + heat * peak * gas) * (1.0 - smoothstep(reach * 0.72, reach, length(p)));
    look.at = web * p + webAt;
    // While light cannot travel, only what is near is seen.
    look.tint *= exp(-fog * max(look.at.z, 0.0));
  }
  return look;
}
// The strings: each point beside a place of one of the loops.
Look loops(uint id, uint rank) {
  ivec2 many = textureSize(strings, 0);
  int i = int(float(rank) / float(total) * float(many.x * many.y));
  uint which = uint(i / many.x);
  vec3 at = texelFetch(strings, ivec2(i % many.x, i / many.x), 0).xyz;
  vec3 middle = vec3(hash(which, 11u), hash(which, 12u), hash(which, 13u)) - 0.5;
  float own = 0.025 + 0.05 * hash(which, 14u);
  float far = few(hash(id, 6u));
  vec3 off = vec3(hash(id, 1u), hash(id, 2u), hash(id, 3u)) - 0.5;
  Look look;
  look.over = 1.0;
  look.grow = 0.9;
  look.at = knot * ((middle * 1.3 + at * own + off * (0.004 + 0.05 * far)) * grown) + knotAt;
  vec3 warm = mix(vec3(1.0, 0.45, 0.22), vec3(0.45, 0.75, 1.0), hash(which, 15u));
  look.tint = mix(warm, vec3(1.0), 0.12) * fresh * 0.03 / (0.5 + max(look.at.z, 0.0));
  return look;
}
// A thing of today, which moves as such a thing does.
Look thing(int w, uint id) {
  bool thin = little[w] >= 0;
  uint i = thin ? uint(little[w]) + id % ${String(SMALL)}u : id;
  vec4 raw = vec4(texelFetch(forms, ivec3(int(i) % side, int(i) / side, slot[w]), 0)) / 65536.0;
  vec3 p = raw.xyz - 0.5;
  // Eight thousand points stand for all until the whole shape has come.
  if (thin && id >= ${String(SMALL)}u) p += (vec3(hash(id, 1u), hash(id, 2u), hash(id, 3u)) - 0.5) * 0.014;
  float v = raw.w * 4.0;
  int stop = min(int(v), 3);
  vec3 c = mix(palette[w * 5 + stop], palette[w * 5 + stop + 1], v - float(stop));
  float one = hash(id, 7u);
  float other = hash(id, 8u);
  Look look;
  look.grow = 1.0 + 0.9 * one * one;
  look.over = over[w];
  float bright = 0.55 + 2.6 * few(one);
  float even = bright;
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
  look.tint = c * shine[w] * bright * (mist > 0.0 ? 1.7 : 1.0);
  look.at = way[w] * p + from[w];
  if (as == 10 && look.at.z > from[w].z) {
    // The hole bends the light of what is behind it: its image is pushed out
    // from the shadow (the lens equation; beat is the hole's radius).
    vec2 off = look.at.xy * from[w].z / look.at.z - from[w].xy;
    float b = max(length(off), 1e-6);
    float bent = 8.0 * beat[w] * (look.at.z - from[w].z) * from[w].z / look.at.z;
    look.at.xy = (from[w].xy + off / b * 0.5 * (b + sqrt(b * b + bent))) * look.at.z / from[w].z;
  }
  return look;
}
Look look(int kind, int w, uint id, uint rank) {
  if (kind == 0) return universe(id, rank, false);
  if (kind == 2) return loops(id, rank);
  return thing(w, id);
}
void main() {
  uint id = uint(gl_VertexID);
  uint rank = (id * stride) & (total - 1u);
  Look a = look(kindA, 0, id, rank);
  if (morph > 0.0) {
    Look b = look(kindB, 1, id, rank);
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
  }
  if (open > 0.0) {
    Look c = universe(id, rank, true);
    float e = clamp((open - 0.35 * hash(id, 10u)) / 0.65, 0.0, 1.0);
    e = e * e * (3.0 - 2.0 * e);
    a.at = mix(a.at, c.at, e);
    a.tint = mix(a.tint, c.tint, e);
    a.grow = mix(a.grow, c.grow, e);
    a.over = mix(a.over, 1.0, e);
  }
  tint = a.tint * weigh;
  show(a.at, size * a.grow / max(a.at.z, 0.02), a.over);
}`;
const LOOPS = `${HEAD}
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
  vec3 warm = mix(vec3(1.0, 0.45, 0.22), vec3(0.45, 0.75, 1.0), hash(which, 15u));
  // What runs along a string, one way round it and the other.
  float wave = pow(0.5 + 0.5 * cos(2.0 * along - time * 1.3 + 90.0 * own), 4.0)
    + pow(0.5 + 0.5 * cos(3.0 * along + time * 1.0 + 40.0 * own), 4.0);
  tint = mix(warm, vec3(1.0), 0.06 + 0.16 * wave) * fresh * (0.05 + 0.13 * wave) / (0.5 + max(q.z, 0.0));
  show(q, 1.5, 1.0);
  gl_PointSize = clamp(3.6 / max(q.z, 0.05), 2.2, 13.0) * max(1.0, soft / 24.0);
  edge = 9.0;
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
in float edge;
out vec4 colour;
void main() {
  vec2 d = gl_PointCoord * 2.0 - 1.0;
  float r = dot(d, d);
  if (r > 1.0) discard;
  float f = (1.0 - r);
  colour = vec4(tint * (edge < 2.5 ? 0.75 : f * f * 1.6), 1.0);
}`;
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
const FINISH = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D sharp, halo, haze;
uniform vec3 veil;
uniform float exposure, time, moved;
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
  c = mix(c / (1.0 + l), c / (1.0 + c), 0.6);
  c = pow(max(c, 0.0), vec3(1.0 / 2.2));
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
  /** The part of the points drawn, from 0 to 1. */
  part: number;
  /** Draws what is solid, under the points; whether it has fine edges. */
  solid: { draw: (view: View) => void; fine: boolean } | null;
}
/** What the solids need to draw where the points do. */
export interface View {
  focal: [number, number];
  aside: [number, number];
  width: number;
  height: number;
}

/** How wide the cone opens. */
export const OPEN = 0.4;

export interface Scene {
  gl: WebGL2RenderingContext;
  state(index: number, data: Uint16Array): void;
  /** A shape of today, whole, or small for the cone. */
  form(id: string, data: Uint16Array, small: boolean): void;
  forget(id: string): void;
  holds(id: string): boolean;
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
): (vertex: string, fragment: string) => Program {
  return (vertex, fragment) => {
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
export function scene(
  canvas: HTMLCanvasElement,
  total: number,
  stride: number,
  loopPoints: number,
): Scene {
  const context = canvas.getContext("webgl2", {
    antialias: false,
    alpha: false,
    powerPreference: "high-performance",
  });
  if (context === null) throw new Error("ce navigateur n’a pas WebGL 2");
  const gl = context;
  const half =
    gl.getExtension("EXT_color_buffer_float") !== null ||
    gl.getExtension("EXT_color_buffer_half_float") !== null;
  const program = programs(gl);
  const matter = program(MATTER, DOT);
  const loops = program(LOOPS, DOT);
  const hoop = program(HOOP, DOT);
  const down = program(WHOLE, DOWN);
  const up = program(WHOLE, UP);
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
  function sized(): void {
    if (canvas.width === width && canvas.height === height) return;
    [width, height] = [canvas.width, canvas.height];
    gl.activeTexture(gl.TEXTURE0);
    for (const t of haze === null ? targets : [...targets, haze]) {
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
    const made = [0, 1, 2, 3, 4, 5, 2].map((i) => {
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
    });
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
    holds: (id) => slots.some((s) => s?.id === id && s.ready),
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
        one("size", (picture.size * narrow) / (mist > 0 ? 4 : 1));
        one("soft", mist > 0 ? narrow / 20 : narrow / 30);
        one("blur", mist > 0 ? 0 : picture.blur * narrow);
        one("mist", mist);
        return one;
      };
      const kinds = [picture.shape, picture.next ?? picture.shape].map((s) =>
        "web" in s ? 0 : "knot" in s ? 2 : 1,
      );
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
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, forms);
      gl.activeTexture(gl.TEXTURE0);
      const many = Math.max(COUNT, Math.round(total * picture.part));
      // Many points, each fainter and finer: the same light.
      const finerBy = (many / COUNT) ** -0.26;
      const paint = (things: (Thing | null)[], thin: boolean): ((n: string, v: number) => void) => {
        const one = set(matter);
        gl.uniform1i(matter("states"), 0);
        gl.uniform1i(matter("forms"), 1);
        gl.uniform1i(matter("strings"), 2);
        gl.uniform1i(matter("side"), wide);
        gl.uniform1ui(matter("total"), total);
        gl.uniform1ui(matter("stride"), stride);
        one("time", picture.time);
        for (const [w, t] of things.entries()) {
          if (t === null) continue;
          const at = (name: string): WebGLUniformLocation | null => matter(`${name}[${String(w)}]`);
          gl.uniformMatrix3fv(at("way"), false, t.way);
          gl.uniform3fv(at("from"), t.from);
          gl.uniform1i(at("play"), t.play);
          gl.uniform1f(at("beat"), t.beat);
          gl.uniform1f(at("over"), t.over);
          gl.uniform1f(at("shine"), t.lit);
          gl.uniform3fv(matter(`palette[${String(5 * w)}]`), t.palette);
          const layer = slots.findIndex((s) => s?.id === t.id && s.ready);
          const whole = !thin && layer > 0;
          gl.uniform1i(at("slot"), whole ? layer : 0);
          gl.uniform1i(at("little"), whole ? -1 : (small.get(t.id) ?? 0) * SMALL);
        }
        return one;
      };

      // First what is solid, then the points over it, hidden where it is
      // nearer; the gas between them on a quarter of the picture.
      const solid = picture.solid;
      gl.bindVertexArray(none);
      if (haze !== null && picture.gas > 0) {
        mist = narrow / 58;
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
        solid.draw({ focal, aside, width, height });
        gl.bindVertexArray(none);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, forms);
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, strings);
        gl.activeTexture(gl.TEXTURE0);
      }
      if (fineFrame !== null) {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fineFrame);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, main.frame);
        gl.blitFramebuffer(
          0,
          0,
          width,
          height,
          0,
          0,
          width,
          height,
          gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT,
          gl.NEAREST,
        );
        gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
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
        gl.bindVertexArray(none);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, null);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, states);
        const dim = mist > 0 ? picture.gas : 1;
        const one = paint(
          [picture.shape, picture.next].map((s) => (s !== null && "thing" in s ? s.thing : null)),
          false,
        );
        gl.uniform1i(matter("kindA"), kinds[0] ?? 0);
        gl.uniform1i(matter("kindB"), kinds[1] ?? 0);
        one("morph", picture.next === null ? 0 : picture.morph);
        one("open", cone === null ? 0 : open);
        one("size", ((picture.size * narrow) / (mist > 0 ? 4 : 1)) * finerBy);
        one("weigh", (COUNT / many / finerBy ** 2) * dim);
        const { web, knot } = picture;
        one("layer", web.layer);
        one("reach", web.reach);
        one("lit", web.lit);
        one("gas", web.gas * (mist > 0 ? 0.6 : 1));
        one("contrast", web.contrast);
        one("lattice", web.lattice);
        one("cold", web.cold);
        one("fog", web.fog);
        gl.uniform3fv(matter("target"), web.target);
        gl.uniform3fv(matter("heat"), web.heat);
        gl.uniform3fv(matter("webAt"), web.from);
        gl.uniformMatrix3fv(matter("web"), false, web.way);
        gl.uniformMatrix3fv(matter("knot"), false, knot.way);
        gl.uniform3fv(matter("knotAt"), knot.from);
        one("fresh", knot.lit);
        one("grown", knot.grown);
        if (cone !== null) {
          gl.uniformMatrix3fv(matter("cone"), false, cone.way);
          gl.uniform3fv(matter("coneAt"), cone.from);
          gl.uniform3fv(matter("held"), cone.held);
          gl.uniform1fv(matter("past"), cone.past);
          gl.uniform1fv(matter("shining"), cone.shining);
          gl.uniform3fv(matter("tone"), cone.tone);
          one("coneLit", cone.lit);
          one("wide", OPEN);
        }
        gl.drawArrays(gl.POINTS, 0, mist > 0 ? Math.ceil(many / 4) : many);
        for (const t of cone?.things ?? []) {
          if (!small.has(t.id)) continue;
          const each = paint([t], true);
          gl.uniform1i(matter("kindA"), 1);
          each("morph", 0);
          each("open", 0);
          each("weigh", 2.8 * dim);
          gl.drawArrays(gl.POINTS, 0, mist > 0 ? SMALL / 4 : SMALL);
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
      gl.uniform1f(finish("time"), ((performance.now() - start) / 1000) % 61);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}

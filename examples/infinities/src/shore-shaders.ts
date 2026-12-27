// How the shore is drawn: the sky and the lake, a person's skin, clothes,
// hair and eyes, the stone and the iron of the quay, and the cloud one falls
// through to reach them. Lengths in decimetres. Every colour comes out linear,
// for the film curve of the page to finish it.

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DShadow;
`;

/** Value noise from mixed integers: the sine hashes of old lose their digits
 * on the graphics cards of phones, and the skin looked cracked. */
const NOISE = `
float mixed(uint h) {
  h ^= h >> 16u;
  h *= 0x7feb352du;
  h ^= h >> 15u;
  h *= 0x846ca68bu;
  h ^= h >> 16u;
  return float(h >> 8u) / 16777216.0;
}
float hash(vec2 p) {
  uvec2 q = uvec2(ivec2(floor(p)) + 32768);
  return mixed(q.x * 0x8da6b343u + q.y * 0xd8163841u);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 17.0; a *= 0.5; }
  return s;
}
float hash3(vec3 p) {
  uvec3 q = uvec3(ivec3(floor(p)) + 32768);
  return mixed(q.x * 0x8da6b343u + q.y * 0xd8163841u + q.z * 0xcb1ab31fu);
}
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y),
    f.z);
}
float squared(float x) { return x * x; }
`;

/** A triangle over the whole picture. */
export const WHOLE = `${HEAD}
out vec2 uv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = p * 2.0 - 1.0;
  gl_Position = vec4(uv, 0.999999, 1.0);
}`;

/** The sky, the Alps across the lake, and the lake. */
export const BACK = `${HEAD}
in vec2 uv;
uniform vec3 eye, right, up, fwd, sun;
uniform float tanHalf, aspect, water, time, gain;
uniform vec2 aside;
out vec4 colour;
${NOISE}
vec3 sky(vec3 rd) {
  float el = rd.y;
  float az = atan(rd.x, -rd.z);
  vec3 zenith = vec3(0.07, 0.19, 0.50), low = vec3(0.66, 0.66, 0.74);
  vec3 c = mix(low, zenith, pow(clamp(el * 1.9, 0.0, 1.0), 0.65));
  float s = max(dot(rd, sun), 0.0);
  c += vec3(1.0, 0.72, 0.45) * (0.25 * pow(s, 6.0) + 0.6 * pow(s, 64.0));
  c += vec3(30.0, 22.0, 14.0) * smoothstep(0.99985, 0.99995, dot(rd, sun));
  // Clouds, thin and high.
  if (el > 0.0) {
    vec2 p = rd.xz / (el + 0.08) + vec2(time * 0.004, 0.0);
    float d = fbm(p * 1.3 + 3.0) * fbm(p * 3.7);
    float cover = smoothstep(0.18, 0.42, d) * smoothstep(0.0, 0.12, el);
    c = mix(c, vec3(0.95, 0.90, 0.86) + 0.25 * pow(s, 4.0), cover * 0.8);
  }
  // Far: the Alps, Mont Blanc among them, snow on the heights.
  float crag = fbm(vec2(az * 26.0, 7.0)) - 0.5;
  float far = 0.035 + 0.055 * fbm(vec2(az * 7.0, 1.0)) + 0.020 * crag + 0.006 * noise(vec2(az * 140.0, 2.0))
    + 0.075 * exp(-squared((az - 0.12) / 0.2)) * (0.85 + 0.6 * crag);
  if (el < far) {
    float snow = smoothstep(0.062, 0.095, el + 0.030 * (fbm(vec2(az * 45.0, el * 110.0)) - 0.5));
    vec3 m = mix(vec3(0.26, 0.31, 0.45), vec3(0.90, 0.80, 0.80), snow);
    m *= 0.8 + 0.4 * fbm(vec2(az * 60.0, el * 140.0) + 3.0);
    // Aerial perspective.
    c = mix(m, low, 0.16 + 0.34 * smoothstep(0.08, 0.0, el));
  }
  // Nearer: the Salève and the Voirons, green turned blue by the air.
  float mid = 0.022 + 0.050 * exp(-squared((az + 0.55) / 0.35)) * (0.8 + 0.4 * fbm(vec2(az * 14.0, 3.0)))
    + 0.016 * fbm(vec2(az * 11.0, 9.0));
  if (el < mid) {
    vec3 g = mix(vec3(0.09, 0.13, 0.12), vec3(0.15, 0.20, 0.20), fbm(vec2(az * 90.0, el * 400.0)));
    c = mix(g, low, 0.26);
  }
  // The far shore: trees and pale houses.
  float shore = 0.0035 + 0.0025 * fbm(vec2(az * 120.0, 4.0));
  if (el < shore) {
    float house = step(0.86, noise(vec2(az * 900.0, el * 1500.0)));
    c = mix(mix(vec3(0.06, 0.09, 0.07), vec3(0.75, 0.70, 0.62), house), low, 0.3);
  }
  return c;
}
void main() {
  vec3 rd = normalize(fwd + tanHalf * ((uv.x - aside.x) * aspect * right + (uv.y - aside.y) * up));
  vec3 c;
  if (rd.y >= 0.0) c = sky(rd);
  else {
    // The lake, its ripples blurred far away.
    float t = (water - eye.y) / rd.y;
    vec3 p = eye + rd * t;
    float far = length(p.xz - eye.xz);
    vec2 g = vec2(0.0);
    float amp = 1.0;
    vec2 q = p.xz * 0.055 + vec2(time * 0.035, time * 0.021);
    for (int i = 0; i < 4; i++) {
      float e = 0.05;
      float h0 = noise(q + 0.3), hx = noise(q + vec2(e, 0.0) + 0.3), hz = noise(q + vec2(0.0, e) + 0.3);
      g += amp * vec2(hx - h0, hz - h0) / e;
      q = q * 2.3 + 11.0;
      amp *= 0.55;
    }
    float calm = 1.0 / (1.0 + far * 0.004);
    vec3 n = normalize(vec3(-g.x * 0.075 * calm, 1.0, -g.y * 0.075 * calm));
    vec3 r = reflect(rd, n);
    r.y = abs(r.y);
    float fres = 0.02 + 0.98 * pow(clamp(1.0 - dot(-rd, n), 0.0, 1.0), 5.0);
    vec3 deep = vec3(0.015, 0.075, 0.09) + vec3(0.02, 0.05, 0.05) * max(dot(n, sun), 0.0);
    c = mix(deep, sky(r), fres);
    c += vec3(9.0, 6.5, 4.0) * pow(max(dot(r, sun), 0.0), 420.0);
    c = mix(c, vec3(0.55, 0.62, 0.74), 1.0 - exp(-far / 16000.0));
  }
  colour = vec4(c * gain, 1.0);
}`;

/** A corner of a part of her, its place held in the part's box. */
export const MESH = `${HEAD}
layout(location = 0) in vec3 p;
layout(location = 1) in vec4 n;
layout(location = 2) in vec2 t;
uniform mat4 vp, light;
uniform vec3 lo, size;
out vec3 wp, wn;
out vec2 uv;
out vec4 lp;
void main() {
  wp = lo + p * size;
  wn = n.xyz;
  uv = t;
  lp = light * vec4(wp, 1.0);
  gl_Position = vp * vec4(wp, 1.0);
}`;

const COMMON = `${HEAD}
in vec3 wp, wn;
in vec2 uv;
in vec4 lp;
uniform vec3 eye, sun;
uniform sampler2DShadow shade;
uniform float soft, gain;
out vec4 colour;
${NOISE}
float shadow() {
  vec3 q = lp.xyz / lp.w * 0.5 + 0.5;
  if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) return 1.0;
  float s = 0.0;
  // As soft as the sun's width makes it, a few millimetres close by.
  vec2 px = vec2(max(1.3 / float(textureSize(shade, 0).x), soft));
  for (int i = -2; i <= 2; i++)
    for (int j = -2; j <= 2; j++)
      s += texture(shade, vec3(q.xy + vec2(i, j) * px * 0.66, q.z - 0.0016));
  return s / 25.0;
}
vec3 ambient(vec3 n) {
  return mix(vec3(0.20, 0.15, 0.12), vec3(0.36, 0.46, 0.66), n.y * 0.5 + 0.5);
}
// The normal bent by a picture of normals, from the derivatives.
vec3 bent(vec3 n, sampler2D map, float much) {
  vec3 dp1 = dFdx(wp), dp2 = dFdy(wp);
  vec2 du1 = dFdx(uv), du2 = dFdy(uv);
  vec3 dp2perp = cross(dp2, n), dp1perp = cross(n, dp1);
  vec3 t = dp2perp * du1.x + dp1perp * du2.x;
  vec3 b = dp2perp * du1.y + dp1perp * du2.y;
  float im = inversesqrt(max(dot(t, t), dot(b, b)));
  vec3 m = texture(map, uv).xyz * 2.0 - 1.0;
  m.xy *= much;
  return normalize(mat3(t * im, -b * im, n) * m);
}
float ggx(vec3 n, vec3 v, vec3 l, float rough, float f0) {
  vec3 h = normalize(v + l);
  float a = rough * rough;
  float nh = max(dot(n, h), 0.0), nl = max(dot(n, l), 0.0), nv = max(dot(n, v), 1e-3);
  float d = a * a / (3.14159 * squared(nh * nh * (a * a - 1.0) + 1.0));
  float k = a / 2.0;
  float vis = 0.25 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k));
  float f = f0 + (1.0 - f0) * pow(clamp(1.0 - dot(v, h), 0.0, 1.0), 5.0);
  return d * vis * f * nl;
}
const vec3 SUNLIGHT = vec3(3.4, 2.7, 2.0);
`;

export const SKIN = `${COMMON}
uniform sampler2D map;
uniform float palmar;
uniform vec3 tipAt, tipWay, tipSide, palmOut;
// The folds of a palm and of its fingers, each a segment and how wide it is.
uniform vec3 foldA[32], foldB[32];
uniform float foldW[32];
// A fingerprint: a loop from below that turns back about its core, one turn
// of phase a ridge, 0.45 mm apart.
float phase(vec2 m) {
  float dx = m.x - 0.3 - 0.12 * (m.y - 0.4);
  float far = m.y > 0.4 ? sqrt(dx * dx + (m.y - 0.4) * (m.y - 0.4) * 1.5) : abs(dx) + 0.01 * (0.4 - m.y) * (0.4 - m.y);
  float turns = far / 0.45 + 0.16 * sin(1.9 * m.x + 0.7 * m.y) + 0.12 * sin(1.1 * m.y - 2.3 * m.x + 1.0);
  turns += atan(m.y + 2.5, m.x - 1.5) / 6.28318 - atan(m.y + 1.0, m.x + 2.2) / 6.28318;
  return turns;
}
void main() {
  vec3 v = normalize(eye - wp);
  vec3 n = normalize(wn);
  if (!gl_FrontFacing) n = -n;
  // Close up, the picture's colour would mottle: its broad tone is kept and
  // its sharp lines, at half strength.
  float near = 1.0 - smoothstep(3.0, 14.0, length(eye - wp));
  vec3 sharp = texture(map, uv).rgb;
  vec3 broad = texture(map, uv, 5.0).rgb;
  float lines = clamp(dot(sharp, vec3(0.33)) / max(dot(texture(map, uv, 2.5).rgb, vec3(0.33)), 1e-3), 0.7, 1.25);
  vec3 albedo = mix(sharp, broad * lines, near * 0.35 * palmar);
  float close = 1.0 - smoothstep(0.9, 3.5, length(eye - wp));
  albedo = mix(albedo, vec3(0.57, 0.34, 0.25), palmar * (0.10 + 0.30 * close));
  float ao = 1.0;
  float rough = 0.46;
  float inner = palmar * smoothstep(0.05, 0.45, dot(normalize(wn), palmOut));
  if (inner > 0.0) {
    float deep = 0.0;
    vec3 across = vec3(0.0);
    for (int i = 0; i < 32; i++) {
      if (foldW[i] <= 0.0) continue;
      vec3 ab = foldB[i] - foldA[i];
      vec3 ap = wp - foldA[i];
      vec3 r = ap - ab * clamp(dot(ap, ab) / dot(ab, ab), 0.0, 1.0);
      r -= palmOut * dot(r, palmOut);
      // A fold wavers, as skin does.
      r += cross(palmOut, normalize(ab)) * (noise3(wp * 9.0) - 0.5) * 0.022;
      float d = length(r) / foldW[i];
      float g = exp(-d * d);
      if (g > deep) {
        deep = g;
        across = r / max(length(r), 1e-4) * d * g;
      }
    }
    n = normalize(n + inner * 0.4 * (across - n * dot(n, across)));
    albedo *= mix(vec3(1.0), vec3(0.90, 0.76, 0.72), inner * deep * (0.45 + 0.9 * noise3(wp * 4.0)));
  }
  // The fingerprint, close to the tip of the forefinger.
  vec3 d = wp - tipAt;
  vec2 m = vec2(dot(d, tipSide), dot(d, tipWay)) * 100.0; // millimetres
  float on = smoothstep(0.1, 0.5, dot(normalize(wn), palmOut))
    * (1.0 - smoothstep(7.0, 10.0, length(m * vec2(1.0, 0.8))));
  if (on > 0.001) {
    float ph = phase(m);
    float r = cos(6.28318 * ph);
    // Ridges finer than the pixels are left flat, or they glitter; the slope
    // is taken by the nearest turn, as the phase jumps where a fork turns.
    float blur = 1.0 - smoothstep(0.1, 0.25, length(fwidth(m)));
    vec2 grad = vec2(phase(m + vec2(0.02, 0.0)) - ph, phase(m + vec2(0.0, 0.02)) - ph);
    grad = (grad - floor(grad + 0.5)) / 0.02;
    vec3 gw = (tipSide * grad.x + tipWay * grad.y) * -sin(6.28318 * ph);
    n = normalize(n - on * blur * 0.6 * (gw - n * dot(n, gw)));
    // Pores along the crests.
    float pore = smoothstep(0.72, 0.9, noise(vec2(ph * 6.0, atan(m.y - 0.4, m.x - 0.3) * 34.0))) * step(0.55, r);
    ao *= 1.0 - on * blur * (0.34 * (0.5 - 0.5 * r) + 0.22 * pore);
    rough = mix(rough, 0.38, on * blur);
  }
  // Two sizes of grain, turned so that no grid shows; seen close up only.
  mat3 turn = mat3(0.00, 0.80, 0.60, -0.80, 0.36, -0.48, -0.60, -0.48, 0.64);
  float grained = 1.0 - smoothstep(3.0, 9.0, length(eye - wp));
  vec3 g = vec3(0.0);
  for (int k = 0; k < 2; k++) {
    vec3 q = turn * wp * (k == 0 ? 68.0 : 143.0) + float(k) * 7.3;
    float e = 0.35;
    float h0 = noise3(q);
    vec3 slope = vec3(noise3(q + vec3(e,0,0)), noise3(q + vec3(0,e,0)), noise3(q + vec3(0,0,e))) - h0;
    float keep = clamp(1.0 - length(fwidth(q)) * 0.9, 0.0, 1.0);
    g += (slope * turn) * keep * (k == 0 ? 0.55 : 0.4);
  }
  // Among the ridges the grain and the pores give way to theirs.
  n = normalize(n - grained * (1.0 - 0.75 * on) * (g - n * dot(n, g)));
  // Skin is not one colour: a little redder here, paler there.
  albedo *= 1.0 + grained * (noise3(turn * wp * 11.0) - 0.5) * vec3(0.12, 0.02, -0.01);
  // Pores, faint darker points.
  vec3 pq = turn * wp * 92.0;
  float pores = smoothstep(0.62, 0.82, noise3(pq)) * clamp(1.0 - length(fwidth(pq)) * 0.8, 0.0, 1.0);
  albedo *= 1.0 - 0.15 * grained * pores * (1.0 - on);
  float sh = shadow();
  float nl = dot(n, sun);
  // Light goes in and comes out redder: soft, warm at the edge of shadow.
  vec3 wrap = clamp((nl + vec3(0.36, 0.28, 0.24)) / vec3(1.36, 1.28, 1.24), 0.0, 1.0);
  vec3 lit = wrap * mix(vec3(0.30, 0.25, 0.22), vec3(1.0), sh);
  vec3 sky = ambient(n);
  sky = mix(sky, vec3(dot(sky, vec3(0.33))) * vec3(1.12, 0.98, 0.9), 0.65);
  float fill = max(dot(n, normalize(vec3(0.7, -0.15, 0.6))), 0.0);
  vec3 c = albedo * (lit * SUNLIGHT / 3.14159 + sky * 0.74 + vec3(0.30, 0.21, 0.15) * fill) * ao;
  c += SUNLIGHT * ggx(n, v, sun, rough, 0.028) * sh * ao;
  // The sky at grazing sight.
  c += ambient(reflect(-v, n)) * 0.10 * pow(clamp(1.0 - dot(n, v), 0.0, 1.0), 4.0) * ao;
  colour = vec4(c * gain, 1.0);
}`;

export const CLOTH = `${COMMON}
uniform sampler2D map, bumps;
uniform float rough, sheen;
void main() {
  vec3 v = normalize(eye - wp);
  vec3 n = normalize(wn);
  if (!gl_FrontFacing) n = -n;
  n = bent(n, bumps, 1.1);
  vec3 albedo = texture(map, uv).rgb;
  albedo *= 1.0 + 0.16 * (noise3(wp * 55.0) - 0.5) * clamp(1.0 - length(fwidth(wp * 55.0)), 0.0, 1.0);
  float sh = shadow();
  float nl = clamp((dot(n, sun) + 0.25) / 1.25, 0.0, 1.0);
  vec3 c = albedo * (nl * sh * SUNLIGHT / 3.14159 + ambient(n) * 0.6);
  c += SUNLIGHT * ggx(n, v, sun, rough, 0.04) * sh;
  c += albedo * sheen * pow(clamp(1.0 - dot(n, v), 0.0, 1.0), 3.0) * (0.5 + sh);
  colour = vec4(c * gain, 1.0);
}`;

export const HAIR = `${COMMON}
uniform sampler2D map;
void main() {
  vec4 t = texture(map, uv);
  if (t.a < 0.35) discard;
  vec3 v = normalize(eye - wp);
  vec3 n = normalize(wn);
  if (!gl_FrontFacing) n = -n;
  // Strands run down the picture: their way from its derivatives.
  vec3 dp1 = dFdx(wp), dp2 = dFdy(wp);
  vec2 du1 = dFdx(uv), du2 = dFdy(uv);
  float det = du1.x * du2.y - du2.x * du1.y;
  vec3 tang = normalize((dp2 * du1.x - dp1 * du2.x) / (abs(det) + 1e-12) * sign(det));
  float sh = shadow();
  float nl = clamp((dot(n, sun) + 0.5) / 1.5, 0.0, 1.0);
  float th = dot(tang + n * 0.08 * (noise(uv * 700.0) - 0.5), normalize(sun + v));
  float spec = pow(sqrt(max(1.0 - th * th, 0.0)), 90.0) * 0.22;
  vec3 c = t.rgb * (nl * sh * SUNLIGHT / 3.14159 + ambient(n) * 0.55)
    + (t.rgb * 2.0 + 0.03) * spec * nl * (0.3 + sh);
  colour = vec4(c * gain, t.a);
}`;

/** Brows and lashes, thin and see-through. */
export const FINE = `${COMMON}
uniform sampler2D map;
void main() {
  float a = texture(map, uv).a * 0.85;
  if (a < 0.02) discard;
  float nl = clamp((dot(normalize(wn), sun) + 0.5) / 1.5, 0.0, 1.0);
  vec3 c = vec3(0.075, 0.045, 0.028) * (nl * shadow() * SUNLIGHT / 3.14159 + ambient(normalize(wn)) * 0.6);
  colour = vec4(c * gain, a);
}`;

export const EYES = `${COMMON}
uniform sampler2D map;
void main() {
  vec4 t = texture(map, uv);
  if (t.a < 0.5) discard;
  vec3 v = normalize(eye - wp);
  vec3 n = normalize(wn);
  vec3 albedo = t.rgb * vec3(0.66, 0.82, 0.9);
  float sh = shadow();
  vec3 c = albedo * (max(dot(n, sun), 0.0) * sh * SUNLIGHT / 3.14159 + ambient(n) * 0.6);
  c += SUNLIGHT * ggx(n, v, sun, 0.08, 0.04) * sh
    + vec3(0.3, 0.35, 0.45) * pow(max(dot(reflect(-v, n), vec3(0.2, 0.8, 0.55)), 0.0), 200.0);
  // A catch of light, or the eye looks dead.
  c += vec3(1.4) * pow(max(dot(n, normalize(v + vec3(-0.3, 0.38, 0.1))), 0.0), 350.0);
  colour = vec4(c * gain, 1.0);
}`;

/** The quay's slabs, and its painted iron where the picture's x is below 0. */
export const STONE = `${COMMON}
void main() {
  vec3 n = normalize(wn);
  vec3 v = normalize(eye - wp);
  vec3 c;
  float sh = shadow();
  if (uv.x < 0.0) {
    vec3 r = reflect(-v, n);
    vec3 paint = vec3(0.025, 0.033, 0.038);
    c = paint * (max(dot(n, sun), 0.0) * sh * SUNLIGHT + ambient(n))
      + ambient(r) * (0.04 + 0.5 * pow(clamp(1.0 - dot(n, v), 0.0, 1.0), 5.0))
      + SUNLIGHT * ggx(n, v, sun, 0.28, 0.05) * sh;
  } else {
    // Slabs of 9 by 6 decimetres, and their joints.
    vec2 q = uv;
    float row = floor(q.y / 6.0);
    q.x += mod(row, 2.0) * 4.5;
    vec2 cell = vec2(floor(q.x / 9.0), row);
    vec2 f = vec2(fract(q.x / 9.0) * 9.0, fract(q.y / 6.0) * 6.0);
    float joint = min(min(f.x, 9.0 - f.x), min(f.y, 6.0 - f.y));
    float w = fwidth(joint) + 0.02;
    float line = 1.0 - smoothstep(0.05 - w, 0.05 + w, joint);
    vec3 base = mix(vec3(0.34, 0.31, 0.27), vec3(0.42, 0.39, 0.34), hash(cell));
    base *= 0.85 + 0.3 * fbm(uv * 0.9) + 0.08 * (noise(uv * 14.0) - 0.5);
    base = mix(base, vec3(0.12, 0.11, 0.10), line * 0.8);
    n = normalize(n + vec3(fbm(uv * 3.0) - 0.5, 0.0, fbm(uv * 3.0 + 9.0) - 0.5) * 0.35);
    c = base * (max(dot(n, sun), 0.0) * sh * SUNLIGHT / 3.14159 + ambient(n) * 0.7);
    c += SUNLIGHT * ggx(n, v, sun, 0.62, 0.03) * sh * 0.5;
  }
  colour = vec4(c * gain, 1.0);
}`;

/** What casts a shadow, its hair cut out as it is drawn. */
export const CAST = `${HEAD}
layout(location = 0) in vec3 p;
layout(location = 2) in vec2 t;
uniform mat4 light;
uniform vec3 lo, size;
out vec2 uv;
void main() { uv = t; gl_Position = light * vec4(lo + p * size, 1.0); }`;
export const CUT = `${HEAD}
in vec2 uv;
uniform sampler2D map;
uniform float cut;
void main() { if (cut > 0.0 && texture(map, uv).a < cut) discard; }`;

/** A picture copied, spread along one way. */
export const SPREAD = `${HEAD}
in vec2 uv;
uniform sampler2D map;
uniform vec2 stride;
uniform float gain;
out vec4 colour;
void main() {
  vec3 s = vec3(0.0);
  float w = 0.0;
  for (int i = -7; i <= 7; i++) {
    float k = exp(-float(i * i) / 24.0);
    s += k * texture(map, uv * 0.5 + 0.5 + stride * float(i)).rgb;
    w += k;
  }
  colour = vec4(s / w * gain, 1.0);
}`;

/** A picture copied as it is. */
export const COPY = `${HEAD}
in vec2 uv;
uniform sampler2D map;
uniform float gain;
out vec4 colour;
void main() { colour = vec4(texture(map, uv * 0.5 + 0.5).rgb * gain, 1.0); }`;

/** The cloud fallen through, from the country above to the quay. */
export const CLOUD = `${HEAD}
in vec2 uv;
uniform float aspect, near, amount, gain;
out vec4 colour;
${NOISE}
void main() {
  vec2 q = uv * vec2(aspect, 1.0);
  float d = clamp((0.75 * fbm(q * near + 3.0) + 0.5 * fbm(q * near * 2.7 + 11.0) - 0.35) * 1.6, 0.0, 1.0);
  float a = clamp(amount * (0.45 + 1.1 * d) + amount * amount * 0.6, 0.0, 1.0);
  vec3 c = mix(vec3(0.34, 0.42, 0.58), vec3(0.78, 0.76, 0.74), d);
  colour = vec4(c * gain * a, a);
}`;

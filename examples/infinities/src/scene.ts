import { COUNT, N } from "./cosmos.ts";

// The picture: points of light added to one another at half precision, their
// halo, then the tones an eye would keep. WebGL 2, for a phone too. The
// states of the universe are one texture, a layer each, so that each point
// may be read at a time of its own: that is what draws the light cone, where
// what is far is seen as it was.

/** Layers of the texture: the mesh, then each state computed. */
export const LAYERS = 22;
/** Places along the cone where its times and colours are given. */
export const MARKS = 33;
const SIDE = Math.sqrt(COUNT);

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp usampler2DArray;
uniform vec2 focal, aside;
uniform mat3 turn;
uniform float away, size, soft, blur, mist;
out vec3 tint;
out float edge;
float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
// Few bright ones among many faint.
float few(float h) { return h * h * h * h; }
void show(vec3 q, float grow) {
  // Out of focus, a point spreads as through a lens, the light its own.
  float lens = blur * abs(1.0 - away / max(q.z, 0.04));
  float wide = sqrt(grow * grow + lens * lens);
  // The gas between the points: each spread wide and faint, as the kernels
  // of the simulations of gas are, on a coarser picture.
  if (mist > 0.0) wide = mist * (1.0 + 0.4 / max(q.z, 0.2));
  // A point smaller than a pixel keeps its light, not its size.
  float drawn = clamp(wide, 1.4, soft);
  tint *= min(1.0, (grow * grow) / (drawn * drawn)) * smoothstep(0.015, 0.09, q.z);
  gl_PointSize = drawn;
  edge = drawn;
  gl_Position = q.z < 0.015 || dot(tint, tint) < 1e-9
    ? vec4(2.0, 2.0, 2.0, 1.0)
    : vec4(q.xy * focal + aside * q.z, 0.0, q.z);
}
`;
const WEB = `${HEAD}
uniform usampler2DArray states;
uniform float layer, cone, reach, lit, gas, contrast, lattice, stretch, open;
uniform vec3 target, heat, focus;
uniform float past[${String(MARKS)}], shining[${String(MARKS)}];
uniform vec3 tone[${String(MARKS)}];
vec4 read(int l) {
  return vec4(texelFetch(states, ivec3(gl_VertexID % ${String(SIDE)}, gl_VertexID / ${String(SIDE)}, l), 0)) / 65536.0;
}
void main() {
  float id = float(gl_VertexID);
  vec4 mesh = read(0);
  float ripple = mesh.w * 65536.0 / 257.0 / 128.0 - 1.0;
  // How far along the cone, 0 at the reader, 1 at the first instant.
  float h = mesh.x;
  float l = layer;
  int mark = min(int(h * ${String(MARKS - 1)}.0), ${String(MARKS - 2)});
  float part = h * ${String(MARKS - 1)}.0 - float(mark);
  if (cone > 0.5) l = mix(past[mark], past[mark + 1], part);
  int l0 = min(int(l), ${String(LAYERS - 2)});
  vec4 a = read(l0);
  vec4 b = read(l0 + 1);
  float f = l - float(l0);
  // The box goes round: the shorter way between two states, and to the eye.
  vec3 way = b.xyz - a.xyz;
  way -= round(way);
  vec3 p = a.xyz + way * f;
  float da = l0 == 0 ? 1.0 : exp2((a.w * 65536.0 - 16384.0) / 4096.0);
  float dense = mix(da, exp2((b.w * 65536.0 - 16384.0) / 4096.0), f);
  // The mesh the points start on is no thing of the sky: each is drawn a
  // little beside its place while they are still in rows.
  float rows = cone > 0.5 ? 1.0 - smoothstep(1.0, 10.0, l) : lattice;
  p += (vec3(hash(id), hash(id + 0.37), hash(id + 0.71)) - 0.5) * rows / ${String(N)}.0;

  // Matter in the dark: blue of thin gas, the embers of the filaments, then
  // the gold and the white of old stars where it is dense.
  float rich = smoothstep(1.0, 90.0, dense);
  vec3 star = mix(vec3(0.07, 0.17, 0.36), vec3(0.60, 0.27, 0.22), smoothstep(0.6, 6.0, dense));
  star = mix(star, vec3(1.0, 0.72, 0.42), smoothstep(4.0, 40.0, dense));
  star = mix(star, vec3(1.0, 0.95, 0.88), smoothstep(40.0, 260.0, dense));
  float shine = 0.05 + 0.10 * dense / (1.0 + 0.035 * dense) + 1.2 * rich * few(hash(id + 0.13));
  // A view through the whole cloud evens its ripples: only peaks show them.
  float peak = exp(contrast * ripple - contrast * contrast * 0.055);
  float big = 1.0 + 1.4 * rich * hash(id + 0.13);
  vec3 q;
  if (cone > 0.5) {
    float along = h + (p.x - mesh.x) - round(p.x - mesh.x);
    vec2 across = p.yz - target.yz;
    across -= round(across);
    float r = length(across);
    vec3 at = vec3(-along, across * 2.0 * along * open);
    vec3 fog = mix(tone[mark], tone[mark + 1], part) * peak;
    float stars = mix(shining[mark], shining[mark + 1], part);
    // Near the reader the cone is narrow: as many points in less room.
    tint = (star * shine * stars + fog) * lit * (1.0 - smoothstep(0.47, 0.5, r)) * min(1.0, along * along * 14.0);
    q = turn * ((at - focus) * stretch);
    big *= 0.8;
  } else {
    p -= target;
    p -= round(p);
    // The box has no edge to be seen: it fades before its sides.
    tint = (star * shine * lit + heat * peak * gas) * (1.0 - smoothstep(reach * 0.72, reach, length(p)));
    q = turn * (p * stretch + focus);
  }
  q.z += away;
  show(q, size * big * focal.y / max(q.z, 0.02));
}`;
const CLOUD = `${HEAD}
layout(location = 0) in vec4 point;
uniform vec3 palette[5];
uniform vec3 place;
uniform mat3 own;
uniform float lit, stretch;
void main() {
  float v = point.w * 4.0;
  int i = min(int(v), 3);
  vec3 colour = mix(palette[i], palette[i + 1], v - float(i));
  float one = hash(float(gl_VertexID) + 0.13);
  tint = colour * lit * (0.55 + 2.6 * few(one));
  vec3 q = turn * (own * (point.xyz - 0.5) * stretch + place);
  q.z += away;
  show(q, size * (1.0 + 0.9 * one * one) * focal.y / max(q.z, 0.02));
}`;
const LOOPS = `${HEAD}
layout(location = 0) in vec3 at;
uniform float points, fresh, grown;
void main() {
  float loop_ = floor(float(gl_VertexID) / points);
  vec3 middle = vec3(hash(loop_ + 1.0), hash(loop_ + 2.3), hash(loop_ + 5.1)) - 0.5;
  float own = 0.025 + 0.05 * hash(loop_ + 9.7);
  vec3 q = turn * ((middle * 1.3 + at * own) * grown);
  q.z += away;
  vec3 warm = mix(vec3(1.0, 0.45, 0.22), vec3(0.45, 0.75, 1.0), hash(loop_ + 3.9));
  tint = mix(warm, vec3(1.0), 0.35) * fresh * 0.4 / (0.5 + max(q.z, 0.0));
  show(q, 1.5);
  gl_PointSize = clamp(5.0 / max(q.z, 0.05), 2.6, 14.0) * max(1.0, soft / 24.0);
  edge = 9.0;
}`;
/** A circle around the cone, at `h` from the reader. */
const HOOP = `${HEAD}
uniform float h, open, stretch;
uniform vec3 focus, colour;
void main() {
  float t = float(gl_VertexID) / 720.0 * 6.2831853;
  vec3 at = vec3(h, vec2(cos(t), sin(t)) * abs(h) * open);
  vec3 q = turn * ((at - focus) * stretch);
  q.z += away;
  tint = colour;
  show(q, size * focal.y / max(q.z, 0.02));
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
/** Halves a picture with the thirteen readings of Jimenez (2014). */
const DOWN = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D from;
uniform vec2 texel;
out vec4 colour;
vec3 at(float x, float y) { return texture(from, uv + texel * vec2(x, y)).rgb; }
void main() {
  vec3 c = at(0., 0.) * .125 + (at(-2., 2.) + at(2., 2.) + at(-2., -2.) + at(2., -2.)) * .03125
    + (at(0., 2.) + at(-2., 0.) + at(2., 0.) + at(0., -2.)) * .0625
    + (at(-1., 1.) + at(1., 1.) + at(-1., -1.) + at(1., -1.)) * .125;
  colour = vec4(min(c, vec3(60.0)), 1.0);
}`;
const UP = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D from;
uniform vec2 texel;
uniform float weight;
out vec4 colour;
vec3 at(float x, float y) { return texture(from, uv + texel * vec2(x, y)).rgb; }
void main() {
  colour = vec4((at(0., 0.) * 4. + (at(-1., 0.) + at(1., 0.) + at(0., 1.) + at(0., -1.)) * 2.
    + at(-1., 1.) + at(1., 1.) + at(-1., -1.) + at(1., -1.)) / 16. * weight, 1.0);
}`;
const FINISH = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D sharp, halo, haze;
uniform vec3 veil;
uniform float exposure, time;
out vec4 colour;
void main() {
  // Half precision overflows where a thousand points meet: held below.
  vec3 c = min(texture(sharp, uv).rgb, 200.0) + min(texture(halo, uv).rgb, 200.0) * 0.5 + min(texture(haze, uv).rgb, 200.0);
  vec2 d = uv - 0.5;
  c = c * exposure + veil * (1.0 - 0.55 * dot(d, d));
  // Bright light goes white through its own colour, and never clips.
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(c / (1.0 + l), c / (1.0 + c), 0.6);
  c = pow(max(c, 0.0), vec3(1.0 / 2.2));
  // A grain under one step of the screen, so that no band shows.
  c += (fract(sin(dot(gl_FragCoord.xy + time, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  colour = vec4(c, 1.0);
}`;

export type Vec3 = [number, number, number];

/** The universe in its box, or along the cone. */
export interface Web {
  layer: number;
  target: Vec3;
  reach: number;
  lit: number;
  gas: number;
  heat: Vec3;
  contrast: number;
  lattice: number;
  stretch: number;
  /** In the box, where it is; along the cone, what is held at the middle. */
  focus: Vec3;
  cone: { past: Float32Array; tone: Float32Array; shining: Float32Array } | null;
}
export interface Cloud {
  id: string;
  /** The thin cloud kept for the cone, rather than the whole one. */
  small: boolean;
  palette: Float32Array;
  place: Vec3;
  own: number[];
  lit: number;
  stretch: number;
}
export interface Hoop {
  h: number;
  colour: Vec3;
}
export interface Picture {
  turn: number[];
  away: number;
  size: number;
  webs: Web[];
  clouds: Cloud[];
  hoops: { list: Hoop[]; stretch: number; focus: Vec3 } | null;
  strings: { at: Float32Array; lit: number; grown: number } | null;
  veil: Vec3;
  exposure: number;
  /** Where the middle of the scene is, in halves of the screen. */
  aside: [number, number];
  /** The lens: how much what is not in focus spreads. */
  blur: number;
  /** The gas between the points. */
  gas: number;
}

/** How wide the cone opens. */
export const OPEN = 0.4;

export interface Scene {
  state(index: number, data: Uint16Array): void;
  cloud(id: string, data: Uint16Array, small: boolean): void;
  forget(id: string): void;
  holds(id: string): number;
  draw(picture: Picture): void;
}

export function scene(canvas: HTMLCanvasElement, loopPoints: number): Scene {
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
  interface Program {
    (name: string): WebGLUniformLocation | null;
    use(): void;
  }
  const program = (vertex: string, fragment: string): Program => {
    const made = gl.createProgram();
    for (const [kind, text] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(kind);
      if (shader === null) throw new Error("shader");
      gl.shaderSource(shader, text);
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
  const web = program(WEB, DOT);
  const cloud = program(CLOUD, DOT);
  const loops = program(LOOPS, DOT);
  const hoop = program(HOOP, DOT);
  const down = program(WHOLE, DOWN);
  const up = program(WHOLE, UP);
  const finish = program(WHOLE, FINISH);

  const states = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, states);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA16UI, SIDE, SIDE, LAYERS);
  for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, p, gl.NEAREST);

  const none = gl.createVertexArray();
  const line = gl.createVertexArray();
  const ink = gl.createBuffer();
  gl.bindVertexArray(line);
  gl.bindBuffer(gl.ARRAY_BUFFER, ink);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

  interface Held {
    array: WebGLVertexArrayObject;
    buffer: WebGLBuffer;
    count: number;
  }
  const clouds = new Map<string, Held>();
  const forget = (key: string): void => {
    const old = clouds.get(key);
    if (old === undefined) return;
    gl.deleteVertexArray(old.array);
    gl.deleteBuffer(old.buffer);
    clouds.delete(key);
  };

  interface Target {
    texture: WebGLTexture;
    frame: WebGLFramebuffer;
    w: number;
    h: number;
  }
  let targets: Target[] = [];
  let haze: Target | null = null;
  let [width, height] = [0, 0];
  function sized(): void {
    if (canvas.width === width && canvas.height === height) return;
    [width, height] = [canvas.width, canvas.height];
    gl.activeTexture(gl.TEXTURE0);
    for (const t of haze === null ? targets : [...targets, haze]) {
      gl.deleteTexture(t.texture);
      gl.deleteFramebuffer(t.frame);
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
  }
  const start = performance.now();

  return {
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
    cloud(id, data, small) {
      const key = small ? `${id}-small` : id;
      forget(key);
      const array = gl.createVertexArray();
      const buffer = gl.createBuffer();
      gl.bindVertexArray(array);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 4, gl.UNSIGNED_SHORT, true, 0, 0);
      gl.bindVertexArray(none);
      clouds.set(key, { array, buffer, count: data.length / 4 });
    },
    forget,
    holds: (id) => clouds.get(id)?.count ?? 0,
    draw(picture) {
      sized();
      const main = targets[0];
      if (main === undefined) return;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      // The narrow side of the screen sees the same width of sky.
      const f = 1.5;
      const tall = width < height;
      const focal: [number, number] = tall ? [f, (f * width) / height] : [(f * height) / width, f];
      const { aside } = picture;
      const narrow = Math.min(width, height);
      let mist = 0;
      const set = (p: Program): ((name: string, v: number) => void) => {
        p.use();
        gl.uniform2fv(p("focal"), focal);
        gl.uniform2fv(p("aside"), aside);
        gl.uniformMatrix3fv(p("turn"), false, picture.turn);
        const one = (name: string, v: number): void => {
          gl.uniform1f(p(name), v);
        };
        one("away", picture.away);
        one("size", (picture.size * narrow) / 1.5 / (mist > 0 ? 4 : 1));
        one("soft", mist > 0 ? narrow / 20 : narrow / 30);
        one("blur", mist > 0 ? 0 : picture.blur * narrow);
        one("mist", mist);
        return one;
      };
      // Twice: the gas on a quarter of the picture, then the points.
      const passes: [Target, number][] = [];
      if (haze !== null && picture.gas > 0) passes.push([haze, narrow / 58]);
      passes.push([main, 0]);
      for (const [target, spread] of passes) {
        mist = spread;
        gl.bindFramebuffer(gl.FRAMEBUFFER, target.frame);
        gl.viewport(0, 0, target.w, target.h);
        gl.clearColor(0, 0, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.bindVertexArray(none);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, null);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, states);
        for (const w of picture.webs) {
          const one = set(web);
          gl.uniform1i(web("states"), 0);
          one("layer", w.layer);
          one("cone", w.cone === null ? 0 : 1);
          one("reach", w.reach);
          one("lit", w.lit * (mist > 0 ? picture.gas : 1));
          one("gas", w.gas * (mist > 0 ? picture.gas * 0.6 : 1));
          one("contrast", w.contrast);
          one("lattice", w.lattice);
          one("stretch", w.stretch);
          one("open", OPEN);
          gl.uniform3fv(web("target"), w.target);
          gl.uniform3fv(web("heat"), w.heat);
          gl.uniform3fv(web("focus"), w.focus);
          if (w.cone !== null) {
            gl.uniform1fv(web("past"), w.cone.past);
            gl.uniform1fv(web("shining"), w.cone.shining);
            gl.uniform3fv(web("tone"), w.cone.tone);
          }
          gl.drawArrays(gl.POINTS, 0, COUNT);
        }
        for (const c of picture.clouds) {
          const held = clouds.get(c.small ? `${c.id}-small` : c.id) ?? clouds.get(`${c.id}-small`);
          if (held === undefined) continue;
          const one = set(cloud);
          // Fewer points carry the light of all.
          const thin = Math.min(9, Math.sqrt(COUNT / held.count) * (c.small ? 0.5 : 1));
          one("lit", c.lit * thin * (mist > 0 ? 1.7 * picture.gas : 1));
          one("stretch", c.stretch);
          gl.uniform3fv(cloud("palette"), c.palette);
          gl.uniform3fv(cloud("place"), c.place);
          gl.uniformMatrix3fv(cloud("own"), false, c.own);
          gl.bindVertexArray(held.array);
          gl.drawArrays(gl.POINTS, 0, mist > 0 ? Math.ceil(held.count / 4) : held.count);
        }
        gl.bindVertexArray(none);
      }
      if (picture.hoops !== null) {
        const one = set(hoop);
        one("open", OPEN);
        one("stretch", picture.hoops.stretch);
        gl.uniform3fv(hoop("focus"), picture.hoops.focus);
        for (const o of picture.hoops.list) {
          one("h", o.h);
          gl.uniform3fv(hoop("colour"), o.colour);
          gl.drawArrays(gl.POINTS, 0, 720);
        }
      }
      if (picture.strings !== null) {
        const one = set(loops);
        gl.bindVertexArray(line);
        gl.bindBuffer(gl.ARRAY_BUFFER, ink);
        gl.bufferData(gl.ARRAY_BUFFER, picture.strings.at, gl.STREAM_DRAW);
        one("points", loopPoints);
        one("fresh", picture.strings.lit);
        one("grown", picture.strings.grown);
        gl.drawArrays(gl.POINTS, 0, picture.strings.at.length / 3);
      }
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
      gl.bindVertexArray(none);
      gl.disable(gl.BLEND);
      const into = (t: Target, from: Target, p: typeof down): void => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, t.frame);
        gl.viewport(0, 0, t.w, t.h);
        gl.bindTexture(gl.TEXTURE_2D, from.texture);
        gl.uniform2f(p("texel"), 1 / from.w, 1 / from.h);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };
      gl.activeTexture(gl.TEXTURE0);
      down.use();
      for (const [i, t] of targets.entries()) {
        const larger = targets[i - 1];
        if (larger !== undefined) into(t, larger, down);
      }
      up.use();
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
      gl.uniform1f(finish("exposure"), picture.exposure);
      gl.uniform1f(finish("time"), ((performance.now() - start) / 1000) % 61);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}

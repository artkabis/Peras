import { COUNT, N, type Snapshot } from "./cosmos.ts";

// The picture: points of light added to one another at half precision, their
// halo, then the tones an eye would keep. WebGL 2, for a phone too.

const POINTS = `#version 300 es
precision highp float;
layout(location = 0) in vec4 before;
layout(location = 1) in vec4 after;
layout(location = 2) in float ripple;
uniform float mixing, size, reach, lit, gas, contrast, lattice, stretch, soft;
uniform vec3 target, heat;
uniform vec2 focal, aside;
uniform mat3 turn;
uniform float away;
out vec3 tint;
out float edge;
float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
// Few bright ones among many faint.
float few(float h) { return h * h * h * h; }
void main() {
  // The box goes round: the shorter way between two states, and to the eye.
  vec3 way = after.xyz - before.xyz;
  way -= round(way);
  vec3 p = before.xyz + way * mixing;
  // The mesh the points start on is no thing of the sky: each is drawn a
  // little beside its place while they are still in rows.
  float id = float(gl_VertexID);
  p += (vec3(hash(id), hash(id + 0.37), hash(id + 0.71)) - 0.5) * lattice / ${String(N)}.0;
  p -= target;
  p -= round(p);
  float far = length(p);
  vec3 q = turn * p * stretch;
  q.z += away;
  float dense = exp2((mix(before.w, after.w, mixing) * 65535.0 - 16384.0) / 4096.0);
  float wave = ripple * 255.0 / 128.0 - 1.0;
  // Matter in the dark: blue of thin gas, then the gold and the white of
  // old stars where it is dense; light grows with the density.
  float rich = smoothstep(1.0, 90.0, dense);
  vec3 cold = mix(vec3(0.07, 0.17, 0.36), vec3(0.60, 0.27, 0.22), smoothstep(0.6, 6.0, dense));
  vec3 star = mix(cold, vec3(1.0, 0.72, 0.42), smoothstep(4.0, 40.0, dense));
  star = mix(star, vec3(1.0, 0.95, 0.88), smoothstep(40.0, 260.0, dense));
  float shine = 0.05 + 0.10 * dense / (1.0 + 0.035 * dense) + 1.2 * rich * few(hash(id + 0.13));
  // A view through the whole cloud evens its ripples: only peaks show them.
  vec3 fog = heat * exp(contrast * wave - contrast * contrast * 0.055);
  tint = star * shine * lit + fog * gas;
  // The box has no edge to be seen: it fades before its sides.
  float fade = 1.0 - smoothstep(reach * 0.72, reach, far);
  float grow = size * (1.0 + 1.4 * rich * hash(id + 0.13)) * focal.y / max(q.z, 0.02);
  // A point smaller than a pixel keeps its light, not its size.
  float drawn = clamp(grow, 1.4, soft);
  tint *= fade * min(1.0, (grow * grow) / (drawn * drawn)) * smoothstep(0.015, 0.09, q.z);
  gl_PointSize = drawn;
  edge = drawn;
  gl_Position = vec4(q.xy * focal + aside * q.z, 0.0, q.z);
  if (q.z < 0.015 || fade <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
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
const LOOPS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 at;
uniform vec2 focal, aside;
uniform mat3 turn;
uniform float away, points, fresh, grown;
out vec3 tint;
out float edge;
float hash(float n) { return fract(sin(n * 78.233) * 43758.5453); }
void main() {
  float loop_ = floor(float(gl_VertexID) / points);
  vec3 place = vec3(hash(loop_ + 1.0), hash(loop_ + 2.3), hash(loop_ + 5.1)) - 0.5;
  float own = 0.025 + 0.05 * hash(loop_ + 9.7);
  vec3 q = turn * ((place * 1.3 + at * own) * grown);
  q.z += away;
  float near = smoothstep(0.02, 0.2, q.z);
  vec3 warm = mix(vec3(1.0, 0.45, 0.22), vec3(0.45, 0.75, 1.0), hash(loop_ + 3.9));
  tint = mix(warm, vec3(1.0), 0.35) * fresh * near * 0.55 / (0.5 + q.z);
  gl_PointSize = clamp(5.0 / q.z, 2.6, 14.0);
  edge = 9.0;
  gl_Position = vec4(q.xy * focal + aside * q.z, 0.0, max(q.z, 0.001));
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
uniform sampler2D sharp, halo;
uniform vec3 veil;
uniform float exposure, time;
out vec4 colour;
void main() {
  vec3 c = texture(sharp, uv).rgb + texture(halo, uv).rgb * 0.55;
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

export interface Look {
  /** The two states around the moment, and how far between. */
  from: number;
  to: number;
  mixing: number;
  target: [number, number, number];
  yaw: number;
  pitch: number;
  away: number;
  /** The points' size, how far they are seen, their own light. */
  size: number;
  reach: number;
  lit: number;
  /** The light of the hot gas, its colour, how much its ripples show. */
  gas: number;
  heat: [number, number, number];
  contrast: number;
  lattice: number;
  stretch: number;
  veil: [number, number, number];
  exposure: number;
  /** The strings: their light, their size. */
  strings: number;
  grown: number;
}

export interface Scene {
  add(snapshot: Snapshot): void;
  ripples(bytes: Uint8Array): void;
  draw(look: Look, loops: Float32Array | null): void;
}

export function scene(canvas: HTMLCanvasElement, loopPoints: number): Scene {
  const context = canvas.getContext("webgl2", {
    antialias: false,
    alpha: false,
    powerPreference: "high-performance",
  });
  if (context === null) throw new Error("WebGL 2");
  const gl = context;
  const half =
    gl.getExtension("EXT_color_buffer_float") !== null ||
    gl.getExtension("EXT_color_buffer_half_float") !== null;
  const program = (
    vertex: string,
    fragment: string,
  ): ((name: string) => WebGLUniformLocation | null) & { use(): void } => {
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
        use() {
          gl.useProgram(made);
        },
      },
    );
  };
  const points = program(POINTS, DOT);
  const loops = program(LOOPS, DOT);
  const down = program(WHOLE, DOWN);
  const up = program(WHOLE, UP);
  const finish = program(WHOLE, FINISH);

  const states: WebGLBuffer[] = [];
  const waves = gl.createBuffer();
  const cloud = gl.createVertexArray();
  const none = gl.createVertexArray();
  const line = gl.createVertexArray();
  const ink = gl.createBuffer();
  gl.bindVertexArray(line);
  gl.bindBuffer(gl.ARRAY_BUFFER, ink);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

  interface Target {
    texture: WebGLTexture;
    frame: WebGLFramebuffer;
    w: number;
    h: number;
  }
  let targets: Target[] = [];
  let [width, height] = [0, 0];
  function sized(): void {
    if (canvas.width === width && canvas.height === height) return;
    [width, height] = [canvas.width, canvas.height];
    for (const t of targets) {
      gl.deleteTexture(t.texture);
      gl.deleteFramebuffer(t.frame);
    }
    targets = Array.from({ length: 6 }, (_, i) => {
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
  }
  const start = performance.now();

  return {
    add(snapshot) {
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, snapshot.data, gl.STATIC_DRAW);
      states.push(buffer);
    },
    ripples(bytes) {
      gl.bindBuffer(gl.ARRAY_BUFFER, waves);
      gl.bufferData(gl.ARRAY_BUFFER, bytes, gl.STATIC_DRAW);
    },
    draw(look, strings) {
      sized();
      const main = targets[0];
      if (main === undefined) return;
      gl.bindFramebuffer(gl.FRAMEBUFFER, main.frame);
      gl.viewport(0, 0, main.w, main.h);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      const [cy, sy, cp, sp] = [
        Math.cos(look.yaw),
        Math.sin(look.yaw),
        Math.cos(look.pitch),
        Math.sin(look.pitch),
      ];
      const turn = [cy, sp * sy, -cp * sy, 0, cp, sp, sy, -sp * cy, cp * cy];
      // The narrow side of the screen sees the same width of sky.
      const f = 1.5;
      const focal: [number, number] =
        width < height ? [f, (f * width) / height] : [(f * height) / width, f];
      // The words are at the foot of a phone, on the left of a wide screen.
      const aside: [number, number] = width < height ? [0, 0.42] : [0.26, 0.06];
      const before = states[look.from];
      const after = states[look.to];
      if (before !== undefined && after !== undefined && look.lit + look.gas > 0) {
        gl.bindVertexArray(cloud);
        for (const [slot, buffer] of [
          [0, before],
          [1, after],
        ] as const) {
          gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
          gl.enableVertexAttribArray(slot);
          gl.vertexAttribPointer(slot, 4, gl.UNSIGNED_SHORT, true, 0, 0);
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, waves);
        gl.enableVertexAttribArray(2);
        gl.vertexAttribPointer(2, 1, gl.UNSIGNED_BYTE, true, 0, 0);
        points.use();
        const one = (name: string, v: number): void => {
          gl.uniform1f(points(name), v);
        };
        one("mixing", look.mixing);
        one("size", (look.size * Math.min(width, height)) / 1.5);
        one("reach", look.reach);
        one("lit", look.lit);
        one("gas", look.gas);
        one("contrast", look.contrast);
        one("lattice", look.lattice);
        one("stretch", look.stretch);
        one("soft", Math.min(width, height) / 34);
        one("away", look.away);
        gl.uniform3fv(points("target"), look.target);
        gl.uniform3fv(points("heat"), look.heat);
        gl.uniform2fv(points("focal"), focal);
        gl.uniform2fv(points("aside"), aside);
        gl.uniformMatrix3fv(points("turn"), false, turn);
        gl.drawArrays(gl.POINTS, 0, COUNT);
      }
      if (strings !== null && look.strings > 0) {
        gl.bindVertexArray(line);
        gl.bindBuffer(gl.ARRAY_BUFFER, ink);
        gl.bufferData(gl.ARRAY_BUFFER, strings, gl.STREAM_DRAW);
        loops.use();
        gl.uniform2fv(loops("focal"), focal);
        gl.uniform2fv(loops("aside"), aside);
        gl.uniformMatrix3fv(loops("turn"), false, turn);
        gl.uniform1f(loops("away"), look.away);
        gl.uniform1f(loops("points"), loopPoints);
        gl.uniform1f(loops("fresh"), look.strings);
        gl.uniform1f(loops("grown"), look.grown);
        gl.drawArrays(gl.POINTS, 0, strings.length / 3);
      }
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
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, targets[1]?.texture ?? null);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(finish("sharp"), 0);
      gl.uniform1i(finish("halo"), 1);
      gl.uniform3fv(finish("veil"), look.veil);
      gl.uniform1f(finish("exposure"), look.exposure);
      gl.uniform1f(finish("time"), ((performance.now() - start) / 1000) % 61);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
